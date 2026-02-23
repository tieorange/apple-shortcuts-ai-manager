import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createAIClient } from "../infrastructure/ai/aiClient.js";
import { PlistGenerator } from "../infrastructure/plistGenerator.js";
import { ShortcutSigner } from "../infrastructure/shortcutSigner.js";
import { GenerateShortcutUseCase, ExportShortcutUseCase } from "../application/useCases.js";
import type { CatalogAction } from "../domain/models.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class CompositionRoot {
    public readonly rawCatalog: { actions: CatalogAction[] };
    public readonly actionCatalog: CatalogAction[];
    public readonly generateUseCase: GenerateShortcutUseCase;
    public readonly exportUseCase: ExportShortcutUseCase;

    constructor() {
        const catalogPath = join(__dirname, "../infrastructure/data/action_catalog.json");
        const parsed = JSON.parse(readFileSync(catalogPath, "utf-8"));
        this.actionCatalog = Array.isArray(parsed) ? parsed : parsed.actions;
        this.rawCatalog = { actions: this.actionCatalog };

        const aiClient = createAIClient();
        const plistGenerator = new PlistGenerator();
        const signer = new ShortcutSigner();

        this.generateUseCase = new GenerateShortcutUseCase(aiClient, this.actionCatalog);
        this.exportUseCase = new ExportShortcutUseCase(plistGenerator, signer);
    }
}

export const compositionRoot = new CompositionRoot();
