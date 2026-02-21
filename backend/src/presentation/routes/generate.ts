import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { GenerateRequestSchema } from "../../domain/models";
import type { CatalogAction } from "../../domain/models";
import { GenerateShortcutUseCase } from "../../application/useCases";
import { AIClient } from "../../infrastructure/anthropicClient";
import { UserInputError, GenerationError } from "../../application/useCases";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const ai = new AIClient();

const catalogPath = join(
    __dirname,
    "../../infrastructure/data/action_catalog.json"
);
const raw = readFileSync(catalogPath, "utf-8");
const catalog = JSON.parse(raw) as CatalogAction[];

const generateUseCase = new GenerateShortcutUseCase(ai, catalog);

export const generateRouter = new Hono();

generateRouter.post(
    "/",
    zValidator("json", GenerateRequestSchema, (result, c) => {
        if (!result.success) {
            return c.json(
                {
                    error: "Invalid request",
                    details: result.error.flatten().fieldErrors,
                },
                400
            );
        }
    }),
    async (c) => {
        const { prompt } = c.req.valid("json");

        try {
            const result = await generateUseCase.execute(prompt);
            return c.json(result, 200);
        } catch (err: any) {
            if (err instanceof UserInputError) {
                return c.json({ error: err.message }, 400);
            }
            if (err instanceof GenerationError) {
                return c.json({ error: err.message, details: err.details }, 502);
            }
            console.error("[generate] Unexpected error:", err);
            return c.json({ error: "An unexpected error occurred." }, 500);
        }
    }
);
