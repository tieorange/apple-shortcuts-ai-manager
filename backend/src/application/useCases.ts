import { readFileSync } from "fs";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { WorkflowSchema } from "../domain/models.ts";
import type { CatalogAction, Workflow } from "../domain/models.ts";
import type {
    AIPort,
    GenerateResult,
    PlistGeneratorPort,
    SignerPort,
} from "./interfaces.ts";
import { SigningError } from "./interfaces.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ---------------------------------------------------------------------------
// GenerateShortcutUseCase
// ---------------------------------------------------------------------------

export class GenerateShortcutUseCase {
    private readonly catalog: CatalogAction[];

    constructor(private readonly ai: AIPort) {
        const catalogPath = join(
            __dirname,
            "../infrastructure/data/action_catalog.json"
        );
        const raw = readFileSync(catalogPath, "utf-8");
        this.catalog = JSON.parse(raw) as CatalogAction[];
    }

    async execute(prompt: string): Promise<GenerateResult> {
        const trimmed = prompt.trim();
        if (!trimmed) {
            throw new UserInputError("Prompt cannot be empty.");
        }
        if (trimmed.length > 2000) {
            throw new UserInputError(
                "Prompt exceeds the 2000-character limit. Please shorten your description."
            );
        }

        const result = await this.ai.generate(trimmed, this.catalog);

        // Validate the returned workflow against our domain schema
        const parsed = WorkflowSchema.safeParse(result.workflow);
        if (!parsed.success) {
            throw new GenerationError(
                "The AI generated an invalid workflow structure. Please try again.",
                parsed.error.flatten()
            );
        }

        return { workflow: parsed.data, warnings: result.warnings };
    }
}

// ---------------------------------------------------------------------------
// ExportShortcutUseCase
// ---------------------------------------------------------------------------

export interface ExportResult {
    bytes: Buffer;
    filename: string;
    /**
     * True when the shortcut is properly signed via `shortcuts sign`.
     * False when signing failed and we're returning the raw unsigned binary.
     */
    signed: boolean;
    warning?: string;
}

export class ExportShortcutUseCase {
    constructor(
        private readonly generator: PlistGeneratorPort,
        private readonly signer: SignerPort
    ) { }

    execute(workflow: Workflow): ExportResult {
        // Validate incoming workflow before compiling
        const parsed = WorkflowSchema.safeParse(workflow);
        if (!parsed.success) {
            throw new ValidationError(
                "Invalid workflow structure.",
                parsed.error.flatten()
            );
        }

        // Compile to binary plist
        let unsignedBytes: Buffer;
        try {
            unsignedBytes = this.generator.generate(parsed.data);
        } catch (err) {
            throw new CompilationError(
                "Failed to compile shortcut. Please check the workflow structure."
            );
        }

        const safeName = parsed.data.name.replace(/[^a-zA-Z0-9 _-]/g, "").trim();
        const filename = `${safeName || "shortcut"}.shortcut`;

        // Attempt signing — fall back to unsigned on failure
        try {
            const signedBytes = this.signer.sign(unsignedBytes);
            return { bytes: signedBytes, filename, signed: true };
        } catch (err) {
            if (err instanceof SigningError) {
                return {
                    bytes: unsignedBytes,
                    filename,
                    signed: false,
                    warning:
                        "Signing failed. Ensure the backend runs on macOS with Shortcuts.app installed. " +
                        "The unsigned file can be dragged into Shortcuts.app manually.",
                };
            }
            throw err;
        }
    }
}

// ---------------------------------------------------------------------------
// Domain Errors
// ---------------------------------------------------------------------------

export class UserInputError extends Error {
    readonly statusCode = 400;
    constructor(message: string) {
        super(message);
        this.name = "UserInputError";
    }
}

export class GenerationError extends Error {
    readonly statusCode = 502;
    readonly details?: unknown;
    constructor(message: string, details?: unknown) {
        super(message);
        this.name = "GenerationError";
        this.details = details;
    }
}

export class ValidationError extends Error {
    readonly statusCode = 422;
    readonly details?: unknown;
    constructor(message: string, details?: unknown) {
        super(message);
        this.name = "ValidationError";
        this.details = details;
    }
}

export class CompilationError extends Error {
    readonly statusCode = 500;
    constructor(message: string) {
        super(message);
        this.name = "CompilationError";
    }
}
