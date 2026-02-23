import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { ExportRequestSchema } from "../../domain/models.js";
import { compositionRoot } from "../compositionRoot.js";
import { ValidationError, CompilationError } from "../../domain/errors.js";

export const exportRouter = new Hono();

exportRouter.post(
    "/",
    zValidator("json", ExportRequestSchema, (result, c) => {
        if (!result.success) {
            return c.json(
                {
                    error: "Invalid workflow structure",
                    details: result.error.flatten().fieldErrors,
                },
                422
            );
        }
    }),
    async (c) => {
        const workflow = c.req.valid("json");

        try {
            const result = await compositionRoot.exportUseCase.execute(workflow);

            const headers: Record<string, string> = {
                "Content-Type": "application/x-apple-shortcut",
                "Content-Disposition": `attachment; filename="${encodeURIComponent(result.filename)}"`,
                "X-Shortcut-Signed": result.signed ? "true" : "false",
            };

            if (result.warning) {
                headers["X-Shortcut-Warning"] = result.warning;
            }

            return new Response(result.bytes, {
                status: result.signed ? 200 : 206,
                headers,
            });
        } catch (err) {
            if (err instanceof ValidationError || err instanceof CompilationError) {
                // CompilationError was previously 500, now 422.
                // CompilationError did not have 'details' property, now it's accessed via (err as any).
                return c.json({ error: err.message, details: (err as any).details }, 422);
            }
            console.error("Export failure:", err);
            return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
        }
    }
);
