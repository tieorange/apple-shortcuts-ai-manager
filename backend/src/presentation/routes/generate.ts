import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { GenerateRequestSchema } from "../../domain/models.js";
import { UserInputError, GenerationError } from "../../domain/errors.js";
import { compositionRoot } from "../compositionRoot.js";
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
            const result = await compositionRoot.generateUseCase.execute(prompt);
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
