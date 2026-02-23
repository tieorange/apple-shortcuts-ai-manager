export type Provider = "anthropic" | "openrouter" | "requesty" | "mock";

export const PROVIDER_CONFIG: Record<
    Provider,
    { baseURL: string; defaultModel: string; extraHeaders?: Record<string, string> }
> = {
    anthropic: {
        baseURL: "https://api.anthropic.com/v1",
        defaultModel: "claude-3-5-sonnet-20241022",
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

export function resolveProvider(): Provider {
    const raw = (process.env.AI_PROVIDER ?? "anthropic").toLowerCase();
    if (raw === "openrouter" || raw === "requesty" || raw === "anthropic" || raw === "mock") {
        return raw as Provider;
    }
    console.warn(
        `[ai] Unknown AI_PROVIDER "${raw}", falling back to "anthropic".`
    );
    return "anthropic";
}
