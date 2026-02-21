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

// ---------------------------------------------------------------------------
// WorkflowService — orchestrates generate + export operations
// ---------------------------------------------------------------------------

export class WorkflowService {
    constructor(
        private readonly ai: AIServicePort,
        private readonly exporter: ExportServicePort
    ) { }

    async generate(prompt: string): Promise<GenerateResponse> {
        return this.ai.generate(prompt);
    }

    async export(workflow: Workflow): Promise<ExportResult> {
        return this.exporter.exportWorkflow(workflow);
    }
}
