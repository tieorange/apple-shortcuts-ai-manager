import { z } from "zod";

// ---------------------------------------------------------------------------
// Domain Schemas — Zod (runtime validation) + TypeScript Types (compile-time)
// ---------------------------------------------------------------------------

export const IconSchema = z.object({
    glyph: z.number().int(),
    color: z.number().int(),
});

export type Icon = z.infer<typeof IconSchema>;

// A MagicVariable connects one action's output to another action's input.
export const MagicVariableValueSchema = z.object({
    Type: z.literal("ActionOutput"),
    OutputUUID: z.string().uuid(),
    OutputName: z.string(),
});

export const MagicVariableSchema = z.object({
    Value: MagicVariableValueSchema,
    WFSerializationType: z.literal("WFTextTokenAttachment"),
});

export type MagicVariable = z.infer<typeof MagicVariableSchema>;

// Action parameter values can be primitives or a MagicVariable reference.
export const ParameterValueSchema = z.union([
    z.string(),
    z.number(),
    z.boolean(),
    MagicVariableSchema,
    z.record(z.unknown()), // catch-all for complex nested values
]);

export type ParameterValue = z.infer<typeof ParameterValueSchema>;

export const ActionSchema = z.object({
    id: z.string().uuid(),
    actionIdentifier: z
        .string()
        .regex(/^[a-z0-9.]+$/, "Action identifier must be a reverse-domain string"),
    parameters: z.record(ParameterValueSchema),
});

export type Action = z.infer<typeof ActionSchema>;

export const WorkflowSchema = z.object({
    name: z.string().min(1).max(64),
    icon: IconSchema,
    actions: z.array(ActionSchema).min(1),
});

export type Workflow = z.infer<typeof WorkflowSchema>;

// ---------------------------------------------------------------------------
// Catalog Action Schema (action_catalog.json entries)
// ---------------------------------------------------------------------------

export const CatalogParameterSchema = z.object({
    key: z.string(),
    label: z.string(),
    type: z.enum(["text", "number", "boolean", "magicVariable", "enum"]),
    options: z.array(z.string()).optional(),
    defaultValue: z.unknown().optional(),
    required: z.boolean(),
});

export type CatalogParameter = z.infer<typeof CatalogParameterSchema>;

export const CatalogActionSchema = z.object({
    id: z.string(),
    name: z.string(),
    identifier: z.string(),
    category: z.string(),
    parameters: z.array(CatalogParameterSchema),
});

export type CatalogAction = z.infer<typeof CatalogActionSchema>;

// ---------------------------------------------------------------------------
// API Request / Response Schemas
// ---------------------------------------------------------------------------

export const GenerateRequestSchema = z.object({
    prompt: z
        .string()
        .min(1, "Prompt cannot be empty")
        .max(2000, "Prompt must be under 2000 characters")
        .transform((s) => s.trim())
        .refine((s) => s.length > 0, "Prompt cannot be whitespace only"),
});

export type GenerateRequest = z.infer<typeof GenerateRequestSchema>;

export const GenerateResponseSchema = z.object({
    workflow: WorkflowSchema,
    warnings: z.array(z.string()),
});

export type GenerateResponse = z.infer<typeof GenerateResponseSchema>;

export const ExportRequestSchema = WorkflowSchema;
export type ExportRequest = Workflow;
