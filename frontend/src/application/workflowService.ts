import type { Workflow, GenerateResponse, ExportResult } from "../domain/types";

// ---------------------------------------------------------------------------
// Outbound port interfaces (Application → Infrastructure boundary)
// ---------------------------------------------------------------------------

export interface AIServicePort {
    generate(prompt: string): Promise<GenerateResponse>;
}

export interface ExportServicePort {
    exportWorkflow(workflow: Workflow): Promise<ExportResult>;
}

export interface FileDownloaderPort {
    download(blob: Blob, filename: string): void;
}

// ---------------------------------------------------------------------------
// WorkflowService — orchestrates generate + export operations
// ---------------------------------------------------------------------------

export class WorkflowService {
    constructor(
        private readonly ai: AIServicePort,
        private readonly exporter: ExportServicePort,
        private readonly downloader: FileDownloaderPort
    ) { }

    async generate(prompt: string): Promise<GenerateResponse> {
        return this.ai.generate(prompt);
    }

    async exportAndDownload(workflow: Workflow): Promise<ExportResult> {
        const result = await this.exporter.exportWorkflow(workflow);
        this.downloader.download(result.blob, result.filename);
        return result;
    }
}
