// ---------------------------------------------------------------------------
// Domain Types — mirrors the backend domain/models.ts (Zod schemas)
// These are the TypeScript source of truth for the frontend.
// ---------------------------------------------------------------------------

export interface Icon {
    glyph: number;
    color: number;
}

export interface MagicVariableValue {
    Type: "ActionOutput";
    OutputUUID: string;
    OutputName: string;
}

export interface MagicVariable {
    Value: MagicVariableValue;
    WFSerializationType: "WFTextTokenAttachment";
}

export type ParameterValue =
    | string
    | number
    | boolean
    | MagicVariable
    | Record<string, unknown>;

export interface Action {
    id: string;
    actionIdentifier: string;
    parameters: Record<string, ParameterValue>;
}

export interface Workflow {
    name: string;
    icon: Icon;
    actions: Action[];
}

// ---------------------------------------------------------------------------
// Catalog Types
// ---------------------------------------------------------------------------

export type ParameterType =
    | "text"
    | "number"
    | "boolean"
    | "magicVariable"
    | "enum";

export interface CatalogParameter {
    key: string;
    label: string;
    type: ParameterType;
    options?: string[];
    defaultValue?: unknown;
    required: boolean;
}

export interface CatalogAction {
    id: string;
    name: string;
    identifier: string;
    category: string;
    parameters: CatalogParameter[];
}

// ---------------------------------------------------------------------------
// API Types
// ---------------------------------------------------------------------------

export interface GenerateResponse {
    workflow: Workflow;
    warnings: string[];
}

export interface ExportResult {
    blob: Blob;
    filename: string;
    signed: boolean;
    warning?: string;
}
