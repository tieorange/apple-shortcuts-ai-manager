import bplistCreator from "bplist-creator";
import type { Workflow, Action } from "../domain/models.ts";
import type { PlistGeneratorPort } from "../application/interfaces.ts";

// ---------------------------------------------------------------------------
// Apple Shortcuts plist structure constants
// ---------------------------------------------------------------------------

const WORKFLOW_CLIENT_VERSION = "1167.0.1";
const WORKFLOW_TYPES = ["NCWidget", "WatchKit"];
const WORKFLOW_MINIMUM_CLIENT_VERSION = 900;

// ---------------------------------------------------------------------------
// PlistGenerator — implements PlistGeneratorPort
// Converts a domain Workflow into a binary Apple Property List buffer.
// ---------------------------------------------------------------------------

export class PlistGenerator implements PlistGeneratorPort {
    generate(workflow: Workflow): Buffer {
        const plistDict = buildShortcutDict(workflow);
        const bytes = bplistCreator(plistDict);
        return Buffer.from(bytes);
    }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function buildShortcutDict(workflow: Workflow): Record<string, unknown> {
    return {
        WFWorkflowClientVersion: WORKFLOW_CLIENT_VERSION,
        WFWorkflowMinimumClientVersion: WORKFLOW_MINIMUM_CLIENT_VERSION,
        WFWorkflowTypes: WORKFLOW_TYPES,
        WFWorkflowIcon: buildIconDict(workflow.icon.glyph, workflow.icon.color),
        WFWorkflowActions: workflow.actions.map(buildActionDict),
        WFWorkflowInputContentItemClasses: [
            "WFStringContentItem",
            "WFURLContentItem",
        ],
    };
}

function buildIconDict(
    glyph: number,
    color: number
): Record<string, unknown> {
    return {
        WFWorkflowIconStartColor: color,
        WFWorkflowIconGlyphNumber: glyph,
    };
}

function buildActionDict(action: Action): Record<string, unknown> {
    const builtParams: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(action.parameters)) {
        builtParams[key] = serializeParameterValue(value);
    }

    return {
        WFWorkflowActionIdentifier: action.actionIdentifier,
        WFWorkflowActionParameters: {
            UUID: action.id,
            ...builtParams,
        },
    };
}

/**
 * Serializes a parameter value to its plist representation.
 * MagicVariables become the special WFTextTokenAttachment dict structure.
 */
function serializeParameterValue(value: unknown): unknown {
    if (value === null || value === undefined) {
        return "";
    }

    // Check if it looks like a MagicVariable
    if (
        typeof value === "object" &&
        !Array.isArray(value) &&
        "WFSerializationType" in (value as Record<string, unknown>) &&
        (value as Record<string, unknown>)["WFSerializationType"] ===
        "WFTextTokenAttachment"
    ) {
        const mv = value as {
            WFSerializationType: string;
            Value: { Type: string; OutputUUID: string; OutputName: string };
        };
        return {
            WFSerializationType: mv.WFSerializationType,
            Value: {
                Type: mv.Value.Type,
                OutputUUID: mv.Value.OutputUUID,
                OutputName: mv.Value.OutputName,
                Aggrandizements: [],
            },
        };
    }

    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return value;
    }

    // Nested objects / arrays pass through as-is
    return value;
}
