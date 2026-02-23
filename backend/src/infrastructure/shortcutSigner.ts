import { spawnSync } from "child_process";
import { writeFileSync, readFileSync, unlinkSync, existsSync } from "fs";
import { randomUUID } from "crypto";
import { join } from "path";
import { execSync } from "child_process";
import { tmpdir } from "os";
import type { SignerPort } from "../application/interfaces.js";
import { SigningError } from "../domain/errors.js";

// ---------------------------------------------------------------------------
// ShortcutSigner — implements SignerPort
// Wraps the macOS `shortcuts sign` CLI via Node.js child_process.
// ---------------------------------------------------------------------------

export class ShortcutSigner implements SignerPort {
    sign(unsignedBytes: Buffer): Buffer {
        const id = randomUUID();
        const inputPath = join(tmpdir(), `${id}.shortcut`);
        const outputPath = join(tmpdir(), `${id}-signed.shortcut`);

        try {
            // Write the unsigned binary plist to a temp file
            writeFileSync(inputPath, unsignedBytes);

            // Call: shortcuts sign --mode anyone --input <in> --output <out>
            const result = spawnSync(
                "shortcuts",
                ["sign", "--mode", "anyone", "--input", inputPath, "--output", outputPath],
                {
                    encoding: "buffer",
                    timeout: 30_000, // 30 second timeout
                }
            );

            if (result.error) {
                throw new SigningError(
                    `shortcuts sign process error: ${result.error.message}. ` +
                    "Ensure the backend runs on macOS with Shortcuts.app installed."
                );
            }

            if (result.status !== 0) {
                const stderr = result.stderr?.toString("utf-8").trim() ?? "";
                throw new SigningError(
                    `shortcuts sign failed (exit ${result.status}): ${stderr}. ` +
                    "Ensure the backend runs on macOS with Shortcuts.app installed."
                );
            }

            if (!existsSync(outputPath)) {
                throw new SigningError(
                    "shortcuts sign did not produce an output file. " +
                    "The shortcut may be malformed."
                );
            }

            return readFileSync(outputPath);
        } finally {
            // Always clean up temp files
            try { if (existsSync(inputPath)) unlinkSync(inputPath); } catch { }
            try { if (existsSync(outputPath)) unlinkSync(outputPath); } catch { }
        }
    }
}
