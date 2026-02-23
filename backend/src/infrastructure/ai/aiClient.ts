import OpenAI from "openai";
import { WorkflowSchema } from "../../domain/models.js";
import type { CatalogAction } from "../../domain/models.ts";
import type { AIPort, GenerateResult } from "../../application/interfaces.ts";
import { resolveProvider, PROVIDER_CONFIG, type Provider } from "./config.js";
import { buildSystemPrompt, OUTPUT_SCHEMA } from "./promptBuilder.js";
import { fuzzyMatchActionIdentifier } from "./fuzzyMatcher.js";
const MOCK_DELAY_MS = 800;

export class AIClient implements AIPort {
    constructor(
        private readonly client: OpenAI,
        private readonly model: string,
        private readonly providerName: Provider,
    ) {
        console.log(`[ai] Provider: ${this.providerName} | Model: ${this.model}`);
    }

    async generate(
        prompt: string,
        catalog: CatalogAction[],
        lastFeedback?: string
    ): Promise<GenerateResult> {
        if (this.providerName === "mock") {
            console.log(`[ai] MOCK MODE: Returning static shortcut instead of calling LLM. Delaying ${MOCK_DELAY_MS}ms`);
            await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
            return {
                workflow: {
                    name: "Mock Pomodoro Timer",
                    icon: { glyph: 59650, color: 4282601983 },
                    actions: [
                        {
                            id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                            actionIdentifier: "is.workflow.actions.timer",
                            parameters: { WFTimerDuration: 1500 }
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

        const userContent = lastFeedback
            ? `${prompt}\n\n<previous_error>Your last response was not valid JSON matching the schema. Error:\n${lastFeedback}\n\nPlease correct it and output ONLY valid JSON, no markdown.</previous_error>`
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
            throw new Error(`AI service error (${this.providerName}): ${err instanceof Error ? err.message : String(err)}`);
        }

        let jsonText = rawText
            .replace(/^```(?:json)?\n?/gm, "")
            .replace(/\n?```$/gm, "")
            .trim();

        const firstBrace = jsonText.indexOf("{");
        const lastBrace = jsonText.lastIndexOf("}");
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            jsonText = jsonText.slice(firstBrace, lastBrace + 1);
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(jsonText);
        } catch (parseErr) {
            throw new Error(`JSON parsing failed: ${String(parseErr)}`);
        }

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
            const errors = validated.error.errors.map(e => `[Path: ${e.path.join(".")}] ${e.message}`).join("\n");
            throw new Error(`Zod schema validation failed:\n${errors}`);
        }

        const warnings: string[] = [];
        const filteredActions = validated.data.actions.filter((action) => {
            if (!catalogIdentifiers.has(action.actionIdentifier)) {
                warnings.push(`Action "${action.actionIdentifier}" is not in the supported catalog and was removed.`);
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

export function createAIClient(): AIClient {
    const providerName = resolveProvider();
    const config = PROVIDER_CONFIG[providerName];

    const apiKey = process.env.AI_API_KEY ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey && providerName !== "mock") {
        throw new Error("No API key found. Set AI_API_KEY (or ANTHROPIC_API_KEY for Anthropic provider).");
    }

    const model = process.env.AI_MODEL ?? config.defaultModel;

    const client = new OpenAI({
        apiKey: apiKey || "mock-key",
        baseURL: config.baseURL,
        defaultHeaders: config.extraHeaders,
    });

    return new AIClient(client, model, providerName);
}
