import type {
    Workflow,
    GenerateResponse,
    ExportResult,
} from "../domain/types";
import type {
    AIServicePort,
    ExportServicePort,
} from "../application/workflowService";

// ---------------------------------------------------------------------------
// ApiClient — implements AIServicePort and ExportServicePort
// All requests go through /api which Vite proxies to the backend.
// ---------------------------------------------------------------------------

export class ApiClient implements AIServicePort, ExportServicePort {
    async generate(prompt: string): Promise<GenerateResponse> {
        const res = await fetch("/api/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt }),
        });

        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new ApiError(
                (body as { error?: string }).error ??
                `Generation failed (HTTP ${res.status})`,
                res.status
            );
        }

        return res.json() as Promise<GenerateResponse>;
    }

    async exportWorkflow(workflow: Workflow): Promise<ExportResult> {
        const res = await fetch("/api/export", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(workflow),
            signal: AbortSignal.timeout(15000),
        });

        if (!res.ok && res.status !== 206) {
            const body = await res.json().catch(() => ({}));
            throw new ApiError(
                (body as { error?: string }).error ??
                `Export failed (HTTP ${res.status})`,
                res.status
            );
        }

        const blob = await res.blob();
        const signed = res.headers.get("X-Shortcut-Signed") === "true";
        const warning = res.headers.get("X-Shortcut-Warning") ?? undefined;

        // Extract filename from Content-Disposition header
        const disposition = res.headers.get("Content-Disposition") ?? "";
        const filenameMatch = disposition.match(/filename="([^"]+)"/);
        const filename = filenameMatch
            ? decodeURIComponent(filenameMatch[1])
            : "shortcut.shortcut";

        return { blob, filename, signed, warning };
    }
}

export class ApiError extends Error {
    constructor(
        message: string,
        public readonly statusCode: number
    ) {
        super(message);
        this.name = "ApiError";
    }
}

// Singleton instance
export const apiClient = new ApiClient();
