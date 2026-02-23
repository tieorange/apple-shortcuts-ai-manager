import type { CatalogAction, Workflow } from "../domain/models.ts";

// ---------------------------------------------------------------------------
// Outbound Ports — Interfaces the Application layer depends on.
// Concrete implementations live in the Infrastructure layer.
// ---------------------------------------------------------------------------

export interface GenerateResult {
    workflow: Workflow;
    /** Non-fatal warnings, e.g. unknown actions stripped from the AI response. */
    warnings: string[];
}

/**
 * Port: AI generation. Generates a Workflow from a natural-language prompt.
 */
export interface AIPort {
    generate(prompt: string, catalog: CatalogAction[], lastFeedback?: string): Promise<GenerateResult>;
}

/**
 * Port: Plist compilation. Converts a domain Workflow to a binary .shortcut bytes buffer.
 */
export interface PlistGeneratorPort {
    generate(workflow: Workflow): Buffer;
}


/**
 * Port: Shortcut signing. Wraps the macOS `shortcuts sign` CLI.
 * Throws SigningError if the CLI is unavailable or fails.
 */
export interface SignerPort {
    sign(unsignedBytes: Buffer): Buffer;
}
