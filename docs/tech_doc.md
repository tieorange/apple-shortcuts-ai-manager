# 📖 ShortcutForge — Technical Documentation

> **ShortcutForge** converts plain-English prompts into downloadable Apple Shortcuts (`.shortcut` files). The AI generates a validated workflow, the user can edit it in a visual canvas, and a signed binary is downloaded ready to install on iPhone or Mac.

---

## 🗺️ Table of Contents

1. [Architecture Overview](#-architecture-overview)
2. [Monorepo Structure](#-monorepo-structure)
3. [Tech Stack](#-tech-stack)
4. [Backend Deep Dive](#-backend-deep-dive)
5. [Frontend Deep Dive](#-frontend-deep-dive)
6. [AI Pipeline](#-ai-pipeline)
7. [Export Pipeline](#-export-pipeline)
8. [MagicVariable System](#-magicvariable-system)
9. [API Reference](#-api-reference)
10. [Zod Schema Reference](#-zod-schema-reference)
11. [Action Catalog](#-action-catalog)
12. [Environment Configuration](#-environment-configuration)
13. [Development Scripts](#-development-scripts)
14. [Testing Deep Dive](#-testing-deep-dive)
15. [Error Handling Reference](#-error-handling-reference)

---

## 🏗️ Architecture Overview

Clean Architecture on both packages. Each layer only depends inward—use cases never import infrastructure.

```
╔══════════════════════════════════════════════════════════════╗
║                 FRONTEND (React + Vite :5173)                ║
║  HeroPage ──► useWorkflowStore ──► WorkflowService           ║
║                 ↑ Zundo history         │ fetch              ║
║         Editor (ReactFlow) ◄────────────┘                    ║
╚══════════════════════════════╪═══════════════════════════════╝
                               │ REST API
╔══════════════════════════════╪═══════════════════════════════╗
║                BACKEND (Hono on Node.js :3000)               ║
║       POST /api/generate     │   POST /api/export            ║
║       GenerateShortcutUseCase│   ExportShortcutUseCase       ║
║               │              │       │          │            ║
║            AIPort     PlistGeneratorPort    SignerPort        ║
║               │                   │              │           ║
║         AIClient          PlistGenerator  ShortcutSigner     ║
║    (Anthropic/OpenRouter)  (bplist-creator) (shortcuts CLI)  ║
╚══════════════════════════════════════════════════════════════╝
```

**Key principle:** Use cases (`useCases.ts`) only reference port interfaces (`AIPort`, `PlistGeneratorPort`, `SignerPort`). The concrete implementations are injected by route files.

---

## 📁 Monorepo Structure

```
apple-shortcuts-ai-manager/
├── .gitignore            # node_modules/, dist/, .env, *.tsbuildinfo
├── Makefile              # Unified dev/build/test commands
├── AGENTS.md             # Guide for AI coding agents
├── docs/
│   ├── prompt.md         # Live system prompt sent to the LLM
│   └── tech_doc.md       # This file
│
├── backend/
│   ├── .env              # Active config (git-ignored)
│   ├── .env.example      # Template with documented variables
│   ├── tsconfig.json     # Node16 resolution, strict, noEmit: false
│   ├── package.json      # tsx watch dev, vitest test
│   └── src/
│       ├── domain/
│       │   └── models.ts            # All Zod schemas → TypeScript types
│       ├── application/
│       │   ├── interfaces.ts        # Port interfaces + SigningError
│       │   ├── useCases.ts          # Business logic, domain error classes
│       │   └── generateUseCase.test.ts  # Vitest unit tests
│       ├── infrastructure/
│       │   ├── anthropicClient.ts   # Multi-provider AI client + mock mode
│       │   ├── plistGenerator.ts    # Binary bplist builder
│       │   ├── shortcutSigner.ts    # macOS `shortcuts sign` CLI wrapper
│       │   └── data/
│       │       └── action_catalog.json  # 33 curated Apple Shortcut actions
│       └── presentation/
│           ├── main.ts              # Hono bootstrap + middleware
│           └── routes/
│               ├── generate.ts      # POST /api/generate
│               └── export.ts        # POST /api/export
│
└── frontend/
    ├── vite.config.ts
    ├── tailwind.config.ts
    ├── tsconfig.json      # bundler resolution, strict + noUnusedLocals
    └── src/
        ├── App.tsx                  # Routes between HeroPage and Editor
        ├── domain/types.ts          # TS interfaces (no Zod, smaller bundle)
        ├── application/
        │   └── workflowService.ts   # Wraps apiClient as use-case methods
        ├── infrastructure/
        │   └── apiClient.ts         # fetch client, implements GeneratorPort+ExporterPort
        └── presentation/
            ├── pages/HeroPage.tsx
            ├── components/editor/
            │   ├── Editor.tsx              # ReactFlow canvas + Dagre layout
            │   ├── EditorHeader.tsx        # Undo/redo/export/reset toolbar
            │   ├── ActionNode.tsx          # Node card with warning badge
            │   ├── ActionCatalogSidebar.tsx # Drag-and-drop action library
            │   └── ParameterInspector.tsx  # Right-panel property editor
            ├── store/
            │   ├── workflowStore.ts        # Zustand + Zundo + persist
            │   └── workflowStore.test.ts   # Undo/redo Vitest tests
            └── utils/
                ├── actionIcons.ts   # actionIdentifier → Lucide icon map
                └── cn.ts            # clsx + tailwind-merge
```

---

## 🔧 Tech Stack

| Layer | Tech | Version | Purpose |
|-------|------|---------|---------|
| Backend runtime | Node.js | ≥22 | ESM, native TS stripping |
| Backend framework | Hono | ^4.7 | Ultra-fast web framework |
| Dev watch | tsx | ^4.19 | Zero-build TypeScript dev server |
| Validation | Zod | ^3.24 | Runtime + compile-time schemas |
| AI SDK | openai | ^4.82 | OpenAI-compat for Anthropic/OpenRouter |
| Plist encoding | bplist-creator | ^0.1.1 | Binary Apple plist format |
| Frontend build | Vite | ^6.4 | HMR dev server |
| Frontend UI | React | ^18 | Component model |
| Styling | Tailwind CSS | ^3 | Utility CSS |
| Canvas | React Flow | ^11 | Node-based graph editor |
| Layout | Dagre | ^0.8 | DAG auto-layout algorithm |
| State | Zustand | ^5 | Minimal global store |
| Undo/Redo | Zundo | ^2 | Temporal Zustand middleware |
| Persistence | zustand/middleware persist | built-in | LocalStorage workflow save |
| Testing | Vitest | ^3.2 | ESM-native test runner |
| Icons | Lucide React | latest | SVG icon set |

---

## 🖥️ Backend Deep Dive

### Domain Layer — `models.ts`

All Zod schemas serve as both runtime validators and TypeScript type sources via `z.infer<>`. Changing a schema automatically updates the TypeScript type.

**`IconSchema`** — Apple SF Symbol glyph ID + color constant integer.

**`MagicVariableSchema`** — Cross-action data link. `OutputUUID` must match another action's `id`:
```typescript
{ Value: { Type: "ActionOutput", OutputUUID: string, OutputName: string },
  WFSerializationType: "WFTextTokenAttachment" }
```

**`ActionSchema`** — One workflow step:
- `id`: UUID v4 (unique per instance, used as plist UUID and for MagicVariable references)
- `actionIdentifier`: regex `/^[a-z0-9.]+$/` — reverse-domain string only
- `parameters`: `Record<string, ParameterValue>` — keys are Apple plist parameter keys

**`WorkflowSchema`** — `name` (1–64 chars), `icon`, `actions[]` (min 1).

**`GenerateRequestSchema`** — trims whitespace, enforces 1–2000 chars, rejects whitespace-only.

**`CatalogParameterSchema`** — each catalog action parameter has `key`, `label`, `type` (`text|number|boolean|magicVariable|enum`), optional `options[]`, `required`.

---

### Application Layer — Use Cases

#### `GenerateShortcutUseCase`

Constructor injects `ai: AIPort` and `catalog: CatalogAction[]`. The catalog comes from the route file (loaded from disk), not from within the use case — enabling clean unit testing.

**`execute(prompt)` flow:**
1. Guard: empty prompt → `UserInputError` (400)
2. Guard: >2000 chars → `UserInputError` (400)
3. Build `validActionIdentifiers` Set from catalog
4. **Retry loop** (max 3 attempts):
   - `ai.generate(prompt, catalog, lastFeedback?)` 
   - `WorkflowSchema.safeParse()` — on failure, stringify Zod errors as `lastFeedback`
   - Check each `actionIdentifier ∈ validActionIdentifiers` — on failure, build error msg as `lastFeedback`
   - Success: add "Recovered after N attempts" warning if attempts > 1
5. After 3 failures: `throw new GenerationError(...)` (502)

#### `ExportShortcutUseCase`

Constructor injects `generator: PlistGeneratorPort` and `signer: SignerPort`.

**`execute(workflow)` flow (synchronous):**
1. Re-validate with `WorkflowSchema.safeParse()` → `ValidationError` (422) on failure
2. `generator.generate(workflow)` → unsigned Buffer → `CompilationError` (500) on exception
3. Sanitize filename: strip non-alphanumeric from `workflow.name`
4. `signer.sign(unsignedBytes)`:
   - Success → `{ bytes: signed, signed: true }`
   - `SigningError` caught → **graceful fallback**: `{ bytes: unsigned, signed: false, warning: "..." }`
   - Other error → propagate

#### Domain Error Classes

| Class | HTTP code | When |
|-------|----------|------|
| `UserInputError` | 400 | Bad prompt |
| `GenerationError` | 502 | AI failed after 3 retries |
| `ValidationError` | 422 | Invalid workflow on export |
| `CompilationError` | 500 | Plist generation crashes |
| `SigningError` | *(internal)* | macOS signing fails; triggers unsigned fallback |

---

### Infrastructure — AI Client (`anthropicClient.ts`)

All 4 providers share the same OpenAI-compatible SDK interface — only base URL, model, and headers differ:

| `AI_PROVIDER` | Base URL | Default Model |
|-------------|---------|--------------|
| `anthropic` | `api.anthropic.com/v1` | `claude-3-5-sonnet-20241022` |
| `openrouter` | `openrouter.ai/api/v1` | `anthropic/claude-3.5-sonnet` |
| `requesty` | `router.requesty.ai/v1` | `anthropic/claude-3-5-sonnet-20241022` |
| `mock` | `http://localhost` | `mock` (no call made) |

**System Prompt Structure (XML):**
- `<role>` — Apple Shortcuts domain expert
- `<rules>` — Must only use catalog identifiers; assign UUID v4 to `id`; output raw JSON only
- `<thinking_process>` — Silent reasoning before generating  
- `<action_catalog>` — full JSON catalog, injected at runtime
- `<output_schema>` — expected JSON structure
- `<examples>` — one-shot reference example

**On retry**, the user message includes the original prompt plus a `<previous_error>` block with the Zod or identifier error string:
```
<your prompt>

<previous_error>
Invalid actionIdentifier generated: is.workflow.actions.get_text.
Must be one of the catalog identifiers.
</previous_error>
```

**JSON extraction:** Strip markdown fences → extract `{...}` substring → `JSON.parse`.

**Fuzzy matching:** Levenshtein distance ≤ 3 auto-corrects minor identifier typos before validation.

**Mock provider:** Returns a hardcoded Pomodoro Timer workflow with an artificial ~800ms delay. No API key needed.

---

### Infrastructure — Plist Generator (`plistGenerator.ts`)

`bplist-creator` serializes a JS object to binary Apple property list format.

**Constants embedded in every generated shortcut:**
```
WFWorkflowClientVersion = "1167.0.1"
WFWorkflowMinimumClientVersion = 900
WFWorkflowTypes = ["NCWidget", "WatchKit"]
WFWorkflowInputContentItemClasses = ["WFStringContentItem", "WFURLContentItem"]
```

**Per-action serialization:**
```javascript
{
  WFWorkflowActionIdentifier: action.actionIdentifier,
  WFWorkflowActionParameters: {
    UUID: action.id,   // Action UUID is embedded in plist params
    ...serializedParameters,
  }
}
```

**Parameter serialization rules:**
- `null`/`undefined` → `""`
- `string | number | boolean` → pass-through
- MagicVariable (`WFSerializationType === "WFTextTokenAttachment"`) → structured dict with `Aggrandizements: []` required field
- Other objects → pass-through as-is

---

### Infrastructure — Shortcut Signer (`shortcutSigner.ts`)

Wraps the macOS `shortcuts` CLI via `spawnSync`:
```bash
shortcuts sign --mode anyone --input /tmp/<uuid>.shortcut --output /tmp/<uuid>-signed.shortcut
```

- **Timeout:** 30,000 ms
- **`--mode anyone`:** Signed for any device, not just the creator
- **Temp file cleanup:** `finally` block always deletes both temp files, even on error
- **Error cases:** `result.error` (spawn failure), `result.status !== 0` (exit code), missing output file
- **Requirement:** macOS with Shortcuts.app (ships with macOS 12 Monterey+)

---

### Presentation — `main.ts`

Startup sequence:
1. Check `AI_API_KEY` env var (process.exit if missing and provider ≠ mock)
2. Hono app with logger + CORS middleware
3. CORS: dev = `*`, production = `FRONTEND_ORIGIN`; exposes `X-Shortcut-Signed` and `X-Shortcut-Warning` headers
4. Routes: `GET /health`, `GET /api/catalog`, `POST /api/generate`, `POST /api/export`
5. 404 fallback + global error handler
6. Listen on `PORT` (default 3000)

---

## 🎨 Frontend Deep Dive

### Zustand Store (`workflowStore.ts`)

**Middleware stack (outermost → innermost):**
```
temporal(     // zundo — undo/redo wrapper
  persist(    // zustand persist — localStorage
    (set, get) => { ...store definition... }
  , { name: "shortcutforge-workflow", partialize: s => ({ workflow: s.workflow }) })
, {
    partialize: s => ({ workflow: s.workflow }),
    equality: (past, curr) => Object.is(past.workflow, curr.workflow),  // ref equality
    limit: 50,
  }
)
```

**Why `Object.is` equality for zundo?**
Without it, `partialize` returns a new object `{ workflow: ... }` every call — always unequal — so every state mutation (including `isGenerating` flips) would push a history entry. `Object.is` compares the workflow reference directly, only recording history when the actual `workflow` object changes.

**Complete state interface:**
```typescript
workflow: Workflow | null;      // null = home screen, non-null = editor
isGenerating: boolean;          // API call in-flight
isExporting: boolean;           // export API call in-flight
warnings: string[];             // non-fatal warnings shown as banners
error: string | null;           // displayed as error banner
exportWarning: string | null;   // "unsigned shortcut" warning

// Mutations (tracked by zundo):
setWorkflow(w) / updateWorkflowName(name) / updateAction(id, params)
addAction(action) / removeAction(id) / reorderActions(actions)
reset() / clearError()

// Async (NOT tracked — only change loading flags):
generate(prompt): Promise<void>
exportShortcut(): Promise<void>
```

**Browser download mechanism in `exportShortcut()`:**
```typescript
const url = URL.createObjectURL(result.blob);
const link = document.createElement("a");
link.href = url; link.download = result.filename;
document.body.appendChild(link); link.click();
document.body.removeChild(link);
URL.revokeObjectURL(url);  // Free object URL memory
```

---

### Editor Canvas (`Editor.tsx`)

**Node generation from workflow:**
```
workflow.actions
  → map to ReactFlow nodes (type="actionNode", position placeholder)
  → Dagre layout (rankdir: "TB", nodeWidth: 300, nodeHeight: 180)
  → assign final x/y positions
  → render <ReactFlow nodes edges />
```

**Edge generation (MagicVariable links):**
For each action, scan each parameter. If value has `WFSerializationType === "WFTextTokenAttachment"`:
```
edge: source = value.Value.OutputUUID → target = currentAction.id
```
Creates a visual data-flow arrow between the producing and consuming nodes.

**Drag-and-drop from sidebar:**
```typescript
onDrop: (event) => {
  const id = event.dataTransfer.getData("actionIdentifier");
  store.addAction({ id: crypto.randomUUID(), actionIdentifier: id, parameters: {} });
}
```

---

### ParameterInspector — One Component Per Parameter Type

| `CatalogParameter.type` | Rendered as | Store action called |
|------------------------|------------|-------------------|
| `"text"` | `<input type="text">` | `updateAction(id, { [key]: value })` |
| `"number"` | `<input type="number">` | `updateAction(id, { [key]: Number(value) })` |
| `"boolean"` | Toggle switch | `updateAction(id, { [key]: checked })` |
| `"enum"` | `<select>` from `param.options[]` | `updateAction(id, { [key]: value })` |
| `"magicVariable"` | Dropdown of upstream action UUIDs+names | `updateAction(id, { [key]: MagicVariable })` |

Every change calls `store.updateAction()`, which creates a new immutable workflow object → triggers Zundo history recording → enables undo.

---

## 🤖 AI Pipeline

```
Prompt entered by user
      │
      ▼
POST /api/generate → GenerateShortcutUseCase.execute(prompt)
      │
   ┌──┴─── attempt loop (max 3) ─────────────────────────┐
   │                                                      │
   │  AIClient.generate(prompt, catalog, lastFeedback?)   │
   │    ├─ Build XML system prompt with full catalog      │
   │    ├─ Call LLM (max_tokens: 4096)                    │
   │    ├─ Strip markdown fences from response            │
   │    ├─ Extract first { ... last }                     │
   │    ├─ JSON.parse()                                   │
   │    ├─ Fuzzy-correct identifiers (Levenshtein ≤ 3)   │
   │    └─ Return { workflow, warnings }                  │
   │                                                      │
   │  WorkflowSchema.safeParse(result.workflow)           │
   │    └─ fail: Zod errors → lastFeedback → continue     │
   │                                                      │
   │  Check identifiers ∈ validActionIdentifiers Set      │
   │    └─ fail: error list → lastFeedback → continue     │
   │                                                      │
   │  Success → return { workflow, warnings }             │
   └──────────────────────────────────────────────────────┘
      │
   throw GenerationError after 3 failures
```

---

## 📦 Export Pipeline

```
store.workflow (Workflow JSON)
      │
      ▼
ExportShortcutUseCase.execute(workflow)
  ├─ Re-validate with WorkflowSchema.safeParse()
  ├─ PlistGenerator.generate(workflow)
  │   ├─ buildShortcutDict: version constants, icon, actions[]
  │   ├─ buildActionDict: WFWorkflowActionIdentifier + serialized params
  │   └─ bplistCreator(dict) → Buffer
  │
  └─ ShortcutSigner.sign(buffer)
      ├─ write to /tmp/<uuid>.shortcut
      ├─ spawnSync("shortcuts sign --mode anyone ...", timeout=30s)
      ├─ read signed output file
      └─ cleanup temp files (always, in finally)
      │
      on SigningError → return unsigned + warning
      │
      ▼
HTTP Response: binary blob + Content-Disposition header
      │
      ▼
Browser: createObjectURL → programmatic <a> click → download
```

---

## 🔗 MagicVariable System

MagicVariables pipe one action's output into another action's input.

**JSON structure:**
```json
{
  "Value": {
    "Type": "ActionOutput",
    "OutputUUID": "<id of the source action>",
    "OutputName": "Text"
  },
  "WFSerializationType": "WFTextTokenAttachment"
}
```

**Example — Get URL content, then show it:**
```json
"actions": [
  { "id": "src-uuid", "actionIdentifier": "is.workflow.actions.url.getcontents",
    "parameters": { "WFURL": "https://api.example.com/data" } },
  { "id": "dst-uuid", "actionIdentifier": "is.workflow.actions.showresult",
    "parameters": {
      "Text": {
        "Value": { "Type": "ActionOutput", "OutputUUID": "src-uuid", "OutputName": "Contents" },
        "WFSerializationType": "WFTextTokenAttachment"
      }
    }
  }
]
```

In the editor, this creates a directed edge from `src-uuid` node to `dst-uuid` node. In the plist, the serializer adds `Aggrandizements: []` to the MagicVariable dict (required by Shortcuts.app).

---

## 📡 API Reference

### `GET /health`
```json
{ "status": "ok", "timestamp": "2026-02-21T18:00:00.000Z" }
```

### `GET /api/catalog`
Returns an array of all 33 `CatalogAction` objects (name, identifier, category, parameters).

### `POST /api/generate`

**Request:** `{ "prompt": string }` (1–2000 chars)

**200 Success:**
```json
{
  "workflow": {
    "name": "Pomodoro Timer",
    "icon": { "glyph": 59650, "color": 4282601983 },
    "actions": [
      { "id": "<uuid>", "actionIdentifier": "is.workflow.actions.timer",
        "parameters": { "WFTimerDuration": 1500 } }
    ]
  },
  "warnings": []
}
```

**Errors:** 400 (bad prompt), 502 (AI failed 3x), 500 (unhandled)

### `POST /api/export`

**Request body:** Full `Workflow` object.

**200 Success:**
```
Content-Type: application/x-apple-shortcut
Content-Disposition: attachment; filename="Pomodoro Timer.shortcut"
X-Shortcut-Signed: true   (or false if macOS signing unavailable)
X-Shortcut-Warning: <message if unsigned>
<binary plist data>
```

---

## 📐 Zod Schema Reference

```typescript
// Primitives
IconSchema = z.object({ glyph: z.number().int(), color: z.number().int() })

MagicVariableSchema = z.object({
  Value: z.object({
    Type: z.literal("ActionOutput"),
    OutputUUID: z.string().uuid(),
    OutputName: z.string(),
  }),
  WFSerializationType: z.literal("WFTextTokenAttachment"),
})

ParameterValueSchema = z.union([
  z.string(), z.number(), z.boolean(),
  MagicVariableSchema,
  z.record(z.unknown()),  // catch-all
])

ActionSchema = z.object({
  id: z.string().uuid(),
  actionIdentifier: z.string().regex(/^[a-z0-9.]+$/),
  parameters: z.record(ParameterValueSchema),
})

WorkflowSchema = z.object({
  name: z.string().min(1).max(64),
  icon: IconSchema,
  actions: z.array(ActionSchema).min(1),
})

// Catalog entry
CatalogParameterSchema = z.object({
  key: z.string(), label: z.string(),
  type: z.enum(["text","number","boolean","magicVariable","enum"]),
  options: z.array(z.string()).optional(),
  defaultValue: z.unknown().optional(),
  required: z.boolean(),
})

CatalogActionSchema = z.object({
  id: z.string(), name: z.string(), identifier: z.string(),
  category: z.string(), parameters: z.array(CatalogParameterSchema),
})

// API
GenerateRequestSchema = z.object({
  prompt: z.string().min(1).max(2000)
    .transform(s => s.trim()).refine(s => s.length > 0),
})
```

---

## 📚 Action Catalog

33 actions in 7 categories in `backend/src/infrastructure/data/action_catalog.json`:

| Category | Actions |
|---------|--------|
| **Text** | Text, Replace Text, Match Text, Split Text |
| **Math** | Calculate, Round Number |
| **Web** | Get Contents of URL, Open URL, Show Web Page |
| **Notifications** | Show Notification, Show Alert, Ask for Input |
| **Files** | Get File, Save File |
| **Date/Time** | Date, Format Date, Adjust Date |
| **Scripting** | If, Repeat, Repeat with Each, Set Variable, Get Variable, Run Shortcut, Stop Shortcut, and more |

Each entry format:
```json
{
  "id": "uuid",
  "name": "Show Notification",
  "identifier": "is.workflow.actions.notification",
  "category": "Notifications",
  "parameters": [
    { "key": "WFNotificationActionTitle", "label": "Title", "type": "text", "required": true },
    { "key": "WFNotificationActionBody",  "label": "Body",  "type": "text", "required": false }
  ]
}
```

---

## ⚙️ Environment Configuration

**`backend/.env`** (copy from `.env.example`):

| Variable | Default | Required | Notes |
|---------|---------|---------|-------|
| `AI_PROVIDER` | `anthropic` | ✅ | `anthropic \| openrouter \| requesty \| mock` |
| `AI_API_KEY` | — | ✅ (except mock) | Provider API key |
| `AI_MODEL` | provider default | ❌ | Override model, e.g. `claude-3-haiku-20240307` |
| `PORT` | `3000` | ❌ | Backend listen port |
| `NODE_ENV` | `development` | ❌ | Set `production` to restrict CORS |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | ❌ | Production CORS origin |

**`frontend/.env.local`** (optional):

| Variable | Default | Notes |
|---------|---------|-------|
| `VITE_API_URL` | `http://localhost:3000` | Backend URL for production |

> 💡 **Free offline testing:** `AI_PROVIDER=mock` — no API key required. Returns a hardcoded Pomodoro Timer shortcut instantly.

---

## 🛠️ Development Scripts

From the **monorepo root:**

```bash
make dev               # Both servers in watch mode (frontend :5173, backend :3000)
make build-frontend    # Vite production build → frontend/dist/
make test              # All Vitest tests (backend + frontend)
make test-backend      # Backend tests only
make test-frontend     # Frontend tests only
```

From individual packages:

```bash
# Backend
npm run dev    # tsx watch --env-file=.env src/presentation/main.ts
npm run start  # node --experimental-strip-types --env-file=.env ...
npm run test   # vitest run

# Frontend
npm run dev    # vite
npm run build  # tsc -b && vite build
npm run test   # vitest run
```

---

## 🧪 Testing Deep Dive

### Backend — `generateUseCase.test.ts`

Pattern: constructor-inject a `vi.fn()` AI mock. Use `mockResolvedValue()` (not `Once`) so the mock survives retry loops.

**Cases covered:**
| Test | Assertion |
|------|----------|
| Valid on first attempt | Returns workflow, `ai.generate` called once |
| Zod failure then success | Second call receives Zod error as `lastFeedback` |
| Invalid identifier then success | Second call receives identifier error |
| 3 failures | Throws `GenerationError` |
| Empty prompt | Throws `UserInputError` without calling AI |
| Whitespace prompt | Same as empty |

### Frontend — `workflowStore.test.ts`

**`beforeEach` reset pattern (critical):**
```typescript
beforeEach(() => {
  useWorkflowStore.setState({
    workflow: null, isGenerating: false, isExporting: false,
    warnings: [], error: null, exportWarning: null,
  });
  useWorkflowStore.temporal.getState().clear();  // Reset undo history
});
```

**Cases covered:**
| Test | Assertion |
|------|----------|
| Fresh store | `pastStates.length === 0` |
| `setWorkflow()` | `pastStates.length === 1` |
| `undo()` | `workflow` reverts |
| `redo()` | `workflow` re-applies |
| `setState({ isGenerating: true })` | `pastStates.length === 0` (equality fn filters it) |

---

## 🔥 Error Handling Reference

### Backend → HTTP mapping

```
UserInputError   → 400 Bad Request
GenerationError  → 502 Bad Gateway
ValidationError  → 422 Unprocessable Entity
CompilationError → 500 Internal Server Error
SigningError     → 200 OK but X-Shortcut-Signed: false + X-Shortcut-Warning header
Unhandled        → 500 (Hono global handler)
```

### Frontend error handling
```typescript
// generate() and exportShortcut() both follow same pattern:
catch (err) {
  set({ error: err instanceof Error ? err.message : "Operation failed.", isLoading: false });
}
// error → displayed as dismissable banner, clearError() hides it
```
