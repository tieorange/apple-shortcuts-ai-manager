import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { ExportRequestSchema } from "../../domain/models.ts";
import { ExportShortcutUseCase } from "../../application/useCases.ts";
import { PlistGenerator } from "../../infrastructure/plistGenerator.ts";
import { ShortcutSigner } from "../../infrastructure/shortcutSigner.ts";
import { ValidationError, CompilationError } from "../../application/useCases.ts";

const plistGenerator = new PlistGenerator();
const signer = new ShortcutSigner();
const exportUseCase = new ExportShortcutUseCase(plistGenerator, signer);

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
    (c) => {
        const workflow = c.req.valid("json");

        try {
            const result = exportUseCase.execute(workflow);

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
            if (err instanceof ValidationError) {
                return c.json({ error: err.message, details: err.details }, 422);
            }
            if (err instanceof CompilationError) {
                return c.json({ error: err.message }, 500);
            }
            console.error("[export] Unexpected error:", err);
            return c.json({ error: "An unexpected error occurred." }, 500);
        }
    }
);
