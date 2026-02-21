import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { generateRouter } from "./routes/generate.ts";
import { exportRouter } from "./routes/export.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const requiredKey = process.env.AI_API_KEY ?? process.env.ANTHROPIC_API_KEY;
if (!requiredKey) {
    console.error(
        "❌  No API key found. Set AI_API_KEY in your environment.\n" +
        "    Copy backend/.env.example to backend/.env and fill it in."
    );
    process.exit(1);
}

const app = new Hono();

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

app.use("*", logger());

app.use(
    "*",
    cors({
        origin:
            process.env.NODE_ENV === "production"
                ? (process.env.FRONTEND_ORIGIN ?? "http://localhost:5173")
                : "*",
        allowMethods: ["GET", "POST", "OPTIONS"],
        allowHeaders: ["Content-Type", "Authorization"],
        exposeHeaders: ["X-Shortcut-Signed", "X-Shortcut-Warning"],
        maxAge: 86400,
    })
);

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

app.get("/health", (c) => c.json({ status: "ok", timestamp: new Date().toISOString() }));

// Serve the action catalog so the frontend can populate the sidebar
const CATALOG_PATH = join(
    __dirname,
    "../infrastructure/data/action_catalog.json"
);
app.get("/api/catalog", (c) => {
    const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf-8"));
    return c.json(catalog);
});

app.route("/api/generate", generateRouter);
app.route("/api/export", exportRouter);

// 404 fallback
app.notFound((c) => c.json({ error: "Not found" }, 404));

// Global error handler
app.onError((err, c) => {
    console.error("[unhandled]", err);
    return c.json({ error: "Internal server error" }, 500);
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------

const PORT = Number(process.env.PORT ?? 3000);

serve(
    { fetch: app.fetch, port: PORT },
    () => {
        console.log(`✅  ShortcutForge backend running at http://localhost:${PORT}`);
    }
);
