import { readFileSync } from "fs";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { WorkflowSchema } from "../domain/models.js";
import type { CatalogAction, Workflow } from "../domain/models.js";
import type {
    AIPort,
    GenerateResult,
    PlistGeneratorPort,
    SignerPort,
} from "./interfaces.js";
import { SigningError, UserInputError, GenerationError, ValidationError, CompilationError } from "../domain/errors.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const MAX_GENERATION_ATTEMPTS = 3;

// ---------------------------------------------------------------------------
// GenerateShortcutUseCase
// ---------------------------------------------------------------------------

export class GenerateShortcutUseCase {
    constructor(
        private readonly ai: AIPort,
        private readonly catalog: CatalogAction[]
    ) { }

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

        const validActionIdentifiers = new Set(this.catalog.map(a => a.identifier));
        let attempts = 0;
        let lastFeedback: string | undefined = undefined;

        while (attempts < MAX_GENERATION_ATTEMPTS) {
            attempts++;

            try {
                // 1. Generate from AI (will throw if JSON/Zod parsing fails)
                const result = await this.ai.generate(trimmed, this.catalog, lastFeedback);

                const workflow = result.workflow;
                const validationErrors: string[] = [];

                // 2. Domain validation (e.g., are action identifiers valid?)
                for (const action of workflow.actions) {
                    if (!validActionIdentifiers.has(action.actionIdentifier)) {
                        validationErrors.push(`Invalid actionIdentifier generated: ${action.actionIdentifier}. Must be one of the catalog identifiers.`);
                    }
                }

                if (validationErrors.length > 0) {
                    lastFeedback = `Validation failed on previous attempt:\n${validationErrors.join('\n')}`;
                    console.log("DOMAIN VALIDATION FAILURE:", validationErrors);
                    continue;
                }

                // 3. Success! If we took >1 attempt, add a warning
                if (attempts > 1 && !result.warnings) {
                    result.warnings = [];
                }
                if (attempts > 1) {
                    result.warnings!.push(`Recovered from validation errors after ${attempts} attempts`);
                }

                return { workflow, warnings: result.warnings };
            } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                lastFeedback = `AI generation failed on previous attempt:\n${message}`;
                console.log("AI GENERATION/PARSING FAILURE:", message);

                if (attempts >= MAX_GENERATION_ATTEMPTS) {
                    throw new GenerationError(`Generation failed validation after ${MAX_GENERATION_ATTEMPTS} attempts`, message);
                }
            }
        }

        throw new GenerationError(`Generation failed validation after ${MAX_GENERATION_ATTEMPTS} attempts`);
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

