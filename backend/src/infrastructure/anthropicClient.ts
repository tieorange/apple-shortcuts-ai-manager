import OpenAI from "openai";
import { WorkflowSchema } from "../domain/models.ts";
import type { CatalogAction, Workflow } from "../domain/models.ts";
import type { AIPort, GenerateResult } from "../application/interfaces.ts";

// ---------------------------------------------------------------------------
// Provider configuration (set via environment variables)
//
//   AI_PROVIDER   = "anthropic" | "openrouter" | "requesty"  (default: anthropic)
//   AI_API_KEY    = your API key for the selected provider
//   AI_MODEL      = model ID (defaults shown below per provider)
//
// All three providers expose an OpenAI-compatible /v1/chat/completions endpoint,
// so we use the official `openai` npm package for all of them.
// ---------------------------------------------------------------------------

type Provider = "anthropic" | "openrouter" | "requesty" | "mock";

const PROVIDER_CONFIG: Record<
    Provider,
    { baseURL: string; defaultModel: string; extraHeaders?: Record<string, string> }
> = {
    anthropic: {
        // Anthropic's OpenAI-compatible shim
        baseURL: "https://api.anthropic.com/v1",
        defaultModel: "claude-3-5-sonnet-20241022",
        // Anthropic shim requires this header
        extraHeaders: { "anthropic-version": "2023-06-01" },
    },
    openrouter: {
        baseURL: "https://openrouter.ai/api/v1",
        defaultModel: "anthropic/claude-3.5-sonnet",
        extraHeaders: {
            "HTTP-Referer": "https://shortcutforge.app",
            "X-Title": "ShortcutForge",
        },
    },
    requesty: {
        baseURL: "https://router.requesty.ai/v1",
        defaultModel: "anthropic/claude-3-5-sonnet-20241022",
    },
    mock: {
        baseURL: "http://localhost",
        defaultModel: "mock",
    },
};

function resolveProvider(): Provider {
    const raw = (process.env.AI_PROVIDER ?? "anthropic").toLowerCase();
    if (raw === "openrouter" || raw === "requesty" || raw === "anthropic" || raw === "mock") {
        return raw as Provider;
    }
    console.warn(
        `[ai] Unknown AI_PROVIDER "${raw}", falling back to "anthropic".`
    );
    return "anthropic";
}

// ---------------------------------------------------------------------------
// System Prompt Builder (XML-structured for maximum Claude clarity)
// ---------------------------------------------------------------------------

function buildSystemPrompt(
    catalog: CatalogAction[],
    outputSchema: string
): string {
    return `<role>
You are an Apple Shortcuts Senior Architecture Engineer with expert knowledge of the Shortcuts plist format, action identifiers, and magic variable wiring.
</role>

<rules>
- ONLY use actions from the provided <action_catalog>. If the user requests functionality not covered by an available action, explain which part cannot be fulfilled and suggest the closest available alternative.
- Assign a unique UUID v4 (random, lowercase hex with hyphens) to every action's "id" field.
- Connect actions using Magic Variables: when Action A produces output, Action B can reference it by embedding a MagicVariable with "OutputUUID" set to Action A's "id".
- Output ONLY valid JSON matching the <output_schema>. No markdown code fences, no commentary, no extra text before or after the JSON.
- Control flow actions (If/Repeat/Menu) require matching "GroupingIdentifier" UUIDs and appropriate "WFControlFlowMode" values (0=start, 1=middle/else, 2=end). Always emit the closing action (WFControlFlowMode: 2) with the same GroupingIdentifier.
- The workflow "name" should be concise, human-readable, and describe what the shortcut does.
- Choose icon glyph and color that match the shortcut's purpose. Use glyph 59652 (bolt) and color 4282601983 (blue) as defaults if uncertain.
</rules>

<thinking_process>
Before generating the JSON, silently work through:
1. Parse the user's intent into discrete workflow steps.
2. Map each step to the most appropriate action from the <action_catalog>. Only use identifiers that appear there.
3. Determine the data flow — which action outputs feed into which action inputs as Magic Variables.
4. Plan control flow groupings (If/Repeat) — assign matching GroupingIdentifier UUIDs.
5. Assign fresh UUID v4s to all action "id" fields.
6. Emit the final JSON with no surrounding text.
</thinking_process>

<action_catalog>
${JSON.stringify(catalog, null, 2)}
</action_catalog>

<output_schema>
${outputSchema}
</output_schema>

<examples>
User: "Set a timer for 5 minutes and show a notification when done"
Output:
{
  "name": "5 Min Timer",
  "icon": { "glyph": 59650, "color": 4282601983 },
  "actions": [
    {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "actionIdentifier": "is.workflow.actions.timer",
      "parameters": { "WFTimerDuration": 300 }
    },
    {
      "id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
      "actionIdentifier": "is.workflow.actions.notification",
      "parameters": {
        "WFNotificationActionTitle": "Timer Done!",
        "WFNotificationActionBody": "Your 5-minute timer has finished."
      }
    }
  ]
}
</examples>`;
}

const OUTPUT_SCHEMA = `{
  "name": "string — shortcut display name (concise)",
  "icon": { "glyph": "number — Apple SF Symbol glyph ID", "color": "number — Apple color constant" },
  "actions": [
    {
      "id": "string — UUID v4",
      "actionIdentifier": "string — must exactly match an identifier from action_catalog",
      "parameters": { "key": "value — string | number | boolean | MagicVariable" }
    }
  ]
}

MagicVariable format:
{
  "Value": { "Type": "ActionOutput", "OutputUUID": "the-source-action-uuid", "OutputName": "Text" },
  "WFSerializationType": "WFTextTokenAttachment"
}`;

function levenshteinDistance(s1: string, s2: string): number {
    if (s1.length < s2.length) return levenshteinDistance(s2, s1);
    if (s2.length === 0) return s1.length;
    let previousRow = Array.from({ length: s2.length + 1 }, (_, i) => i);
    for (let i = 0; i < s1.length; i++) {
        let currentRow = [i + 1];
        for (let j = 0; j < s2.length; j++) {
            let insertions = previousRow[j + 1] + 1;
            let deletions = currentRow[j] + 1;
            let substitutions = previousRow[j] + (s1[i] === s2[j] ? 0 : 1);
            currentRow.push(Math.min(insertions, deletions, substitutions));
        }
        previousRow = currentRow;
    }
    return previousRow[previousRow.length - 1];
}

function fuzzyMatchActionIdentifier(
    rawIdentifier: string,
    validIdentifiers: Set<string>,
    maxDistance: number = 3
): string | null {
    if (validIdentifiers.has(rawIdentifier)) return rawIdentifier;

    // Find closest match
    let bestMatch: string | null = null;
    let minDistance = Infinity;

    for (const valid of validIdentifiers) {
        const dist = levenshteinDistance(rawIdentifier, valid);
        if (dist < minDistance) {
            minDistance = dist;
            bestMatch = valid;
        }
    }

    return minDistance <= maxDistance ? bestMatch : null;
}

// ---------------------------------------------------------------------------
// AIClient — provider-agnostic, implements AIPort
// ---------------------------------------------------------------------------

export class AIClient implements AIPort {
    private readonly client: OpenAI;
    private readonly model: string;
    private readonly providerName: Provider;

    constructor() {
        this.providerName = resolveProvider();
        const config = PROVIDER_CONFIG[this.providerName];

        const apiKey = process.env.AI_API_KEY ?? process.env.ANTHROPIC_API_KEY;
        if (!apiKey && this.providerName !== "mock") {
            throw new Error(
                "No API key found. Set AI_API_KEY (or ANTHROPIC_API_KEY for Anthropic provider)."
            );
        }

        this.model = process.env.AI_MODEL ?? config.defaultModel;

        this.client = new OpenAI({
            apiKey,
            baseURL: config.baseURL,
            defaultHeaders: config.extraHeaders,
        });

        console.log(
            `[ai] Provider: ${this.providerName} | Model: ${this.model} | Base: ${config.baseURL}`
        );
    }

    async generate(
        prompt: string,
        catalog: CatalogAction[]
    ): Promise<GenerateResult> {
        if (this.providerName === "mock") {
            console.log("[ai] MOCK MODE: Returning static shortcut instead of calling LLM.");
            await new Promise((resolve) => setTimeout(resolve, 800)); // Simulate slight network delay
            return {
                workflow: {
                    name: "Mock Pomodoro Timer",
                    icon: { glyph: 59650, color: 4282601983 },
                    actions: [
                        {
                            id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                            actionIdentifier: "is.workflow.actions.timer",
                            parameters: { WFTimerDuration: 1500 } // 25 minutes
                        },
                        {
                            id: "b2c3d4e5-f6a7-8901-bcde-f12345678901",
                            actionIdentifier: "is.workflow.actions.notification",
                            parameters: {
                                WFNotificationActionTitle: "Pomodoro Finished!",
                                WFNotificationActionBody: "Take a 5 minute break."
                            }
                        }
                    ]
                },
                warnings: ["Using mock AI provider. No real AI request was made."]
            };
        }

        const systemPrompt = buildSystemPrompt(catalog, OUTPUT_SCHEMA);
        const catalogIdentifiers = new Set(catalog.map((a) => a.identifier));
        return this.attemptGenerate(prompt, systemPrompt, catalogIdentifiers);
    }

    private async attemptGenerate(
        prompt: string,
        systemPrompt: string,
        catalogIdentifiers: Set<string>,
        previousError?: string
    ): Promise<GenerateResult> {
        const userContent = previousError
            ? `${prompt}\n\n<previous_error>Your last response was not valid JSON matching the schema. Error:\n${previousError}\n\nPlease correct it and output ONLY valid JSON, no markdown.</previous_error>`
            : prompt;

        let rawText: string;
        try {
            const completion = await this.client.chat.completions.create({
                model: this.model,
                max_tokens: 4096,
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userContent },
                ],
            });

            rawText = completion.choices[0]?.message?.content?.trim() ?? "";
            if (!rawText) throw new Error("Empty response from AI provider.");
        } catch (err) {
            throw new Error(
                `AI service error (${this.providerName}): ${err instanceof Error ? err.message : String(err)}`
            );
        }

        // Strip any accidental markdown code fences
        let jsonText = rawText
            .replace(/^```(?:json)?\n?/gm, "")
            .replace(/\n?```$/gm, "")
            .trim();

        // One more fallback: if Claude dumped some text before the `{`
        const firstBrace = jsonText.indexOf("{");
        const lastBrace = jsonText.lastIndexOf("}");
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            jsonText = jsonText.slice(firstBrace, lastBrace + 1);
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(jsonText);
        } catch (parseErr) {
            if (!previousError) {
                return this.attemptGenerate(
                    prompt,
                    systemPrompt,
                    catalogIdentifiers,
                    `JSON parsing failed: ${String(parseErr)}`
                );
            }
            throw new Error(
                "The AI couldn't generate a valid shortcut. Try simplifying your description."
            );
        }

        // --- Fuzzy Match Pre-Pass ---
        // Before strict Zod validation, silently auto-correct minor identifier typos
        // e.g. "is.workflow.actions.get_text" -> "is.workflow.actions.gettext"
        if (parsed && typeof parsed === "object" && "actions" in parsed && Array.isArray(parsed.actions)) {
            parsed.actions.forEach((a: any) => {
                if (a && typeof a.actionIdentifier === "string") {
                    const matched = fuzzyMatchActionIdentifier(a.actionIdentifier, catalogIdentifiers);
                    if (matched && matched !== a.actionIdentifier) {
                        a.actionIdentifier = matched;
                    }
                }
            });
        }

        const validated = WorkflowSchema.safeParse(parsed);
        if (!validated.success) {
            if (!previousError) {
                // Flatten and stringify Zod errors for the AI to understand what it did wrong
                const errors = validated.error.errors.map(e => `[Path: ${e.path.join(".")}] ${e.message}`).join("\n");
                return this.attemptGenerate(
                    prompt,
                    systemPrompt,
                    catalogIdentifiers,
                    `Zod schema validation failed with these errors:\n${errors}`
                );
            }
            throw new Error(
                "The AI couldn't generate a valid shortcut structure. Try simplifying your description."
            );
        }

        // Strip unknown action identifiers and warn
        const warnings: string[] = [];
        const filteredActions = validated.data.actions.filter((action) => {
            if (!catalogIdentifiers.has(action.actionIdentifier)) {
                warnings.push(
                    `Action "${action.actionIdentifier}" is not in the supported catalog and was removed.`
                );
                return false;
            }
            return true;
        });

        return {
            workflow: { ...validated.data, actions: filteredActions },
            warnings,
        };
    }
}
