import type {
    Workflow,
    GenerateResponse,
    ExportResult,
    CatalogAction,
} from "../domain/types";
import type {
    AIServicePort,
    ExportServicePort,
} from "../application/workflowService";
import { type HttpClient, httpClient } from "./httpClient";

// ---------------------------------------------------------------------------
// ApiClient — implements AIServicePort and ExportServicePort
// All requests go through /api which Vite proxies to the backend.
// ---------------------------------------------------------------------------

const EXPORT_TIMEOUT_MS = 15000;

export class ApiClient implements AIServicePort, ExportServicePort {
    constructor(private readonly http: HttpClient) { }

    async getCatalog(): Promise<CatalogAction[]> {
        const res = await this.http.get("/api/catalog");
        if (!res.ok) {
            throw new ApiError(`Catalog fetch failed (HTTP ${res.status})`, res.status);
        }
        return res.json() as Promise<CatalogAction[]>;
    }

    async generate(prompt: string): Promise<GenerateResponse> {
        const res = await this.http.post("/api/generate", { prompt });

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
        const res = await this.http.post("/api/export", workflow, {
            signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS),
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
export const apiClient = new ApiClient(httpClient);
