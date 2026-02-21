# 🤖 AGENTS.md — AI Agent Guide for ShortcutForge

> This file is written specifically for AI coding assistants (Gemini, Claude, Copilot, etc.) working in this repo. Read it completely before making any change. It tells you how the code is organized, what rules to follow, common traps to avoid, and step-by-step recipes for common tasks.

---

## 📌 Project Summary

**ShortcutForge** is a monorepo web app that converts plain-English prompts into downloadable Apple Shortcuts. It has two packages:

| Package | Tech stack | Dev port |
|---------|-----------|---------|
| `backend/` | Node.js, Hono, TypeScript, Zod, tsx | `:3000` |
| `frontend/` | React 18, Vite, TypeScript, Tailwind CSS, React Flow | `:5173` |

---

## 🗺️ Mental Model — Read This First

Before touching any file, understand this:

```
DOMAIN (pure business logic, no dependencies)
   ↑ depends on
APPLICATION (use-cases + port interfaces)
   ↑ depends on
INFRASTRUCTURE (AI client, plist generator, signer, HTTP client)
   ↑ depends on
PRESENTATION (HTTP routes, React components, Zustand store)
```

**The iron rule:** each layer only imports from layers below it. A use case must never `import` `anthropicClient.ts`. A React component must never call `fetch()` directly.

---

## 📋 Critical Files — Know These Before Editing

### Backend critical files

| File | Importance | If you edit this… |
|------|-----------|------------------|
| `backend/src/domain/models.ts` | ⭐⭐⭐ | All Zod schemas. Every schema change ripples to TS types, frontend types, tests, and documentation. |
| `backend/src/application/interfaces.ts` | ⭐⭐⭐ | Port interfaces. Any change here affects all implementations and tests. |
| `backend/src/application/useCases.ts` | ⭐⭐⭐ | Core business logic. Changes require corresponding test updates. |
| `backend/src/infrastructure/anthropicClient.ts` | ⭐⭐ | AI provider logic. Adding a provider = add to type, config map, and `.env.example`. |
| `backend/src/infrastructure/data/action_catalog.json` | ⭐⭐ | Source of truth for valid action identifiers. Adding an action = also add icon in frontend. |
| `backend/src/presentation/main.ts` | ⭐ | Server bootstrap. Only touch for new middleware or route registration. |
| `backend/src/presentation/routes/generate.ts` | ⭐⭐ | Wires use case. If constructor changes, this file must be updated too. |

### Frontend critical files

| File | Importance | If you edit this… |
|------|-----------|------------------|
| `frontend/src/domain/types.ts` | ⭐⭐⭐ | Must stay in sync with `backend/src/domain/models.ts` manually. |
| `frontend/src/presentation/store/workflowStore.ts` | ⭐⭐⭐ | All UI state. Changes affect every component. Also update tests. |
| `frontend/src/presentation/components/editor/Editor.tsx` | ⭐⭐ | ReactFlow canvas. Handle node/edge generation carefully. |
| `frontend/src/presentation/components/editor/ParameterInspector.tsx` | ⭐⭐ | One render branch per param type. Adding a type = add a branch here. |
| `frontend/src/presentation/utils/actionIcons.ts` | ⭐ | Map from `actionIdentifier` to Lucide icon. Add entry for every new catalog action. |

---

## 🏛️ Architecture Rules — Never Violate These

### Rule 1: Clean Layer Separation
```typescript
// ✅ Use case imports domain + interfaces
import { WorkflowSchema } from "../domain/models";
import type { AIPort } from "./interfaces";

// ❌ Use case directly importing infrastructure
import { AIClient } from "../infrastructure/anthropicClient"; // NEVER
```

### Rule 2: Constructor Injection Only
Dependencies must be injected through the constructor. Never instantiate infrastructure inside a use case:
```typescript
// ✅ Correct
export class GenerateShortcutUseCase {
  constructor(private readonly ai: AIPort, private readonly catalog: CatalogAction[]) {}
}

// ❌ Wrong — breaks testability
export class GenerateShortcutUseCase {
  private ai = new AIClient(); // hardcoded dependency
}
```

### Rule 3: Zod is Backend-Only
The frontend uses plain TypeScript interfaces (not Zod) to keep the browser bundle lean. Never import `zod` in frontend files.

### Rule 4: All State Through the Store
React components must not use local `useState` for workflow data. Everything goes through `useWorkflowStore()`:
```typescript
// ✅ Correct
const { workflow, updateAction } = useWorkflowStore();

// ❌ Wrong
const [localWorkflow, setLocalWorkflow] = useState<Workflow>(...)
```

### Rule 5: Immutable Zustand Updates
When writing store mutations, always spread to create a new object. Never mutate in place:
```typescript
// ✅ Correct
set(state => ({
  workflow: { ...state.workflow, name: newName }
}));

// ❌ Wrong — mutates existing object, Zundo won't detect the change
set(state => {
  state.workflow!.name = newName;  // mutation!
  return state;
});
```

---

## 🔑 Key Implementation Details to Know

### UUID v4 for Action IDs
Every action instance needs a UUID v4 `id`. In the backend use `uuid` package. In the frontend use the native API:
```typescript
// Backend
import { v4 as uuidv4 } from "uuid";
const id = uuidv4();

// Frontend
const id = crypto.randomUUID();
```

### Action Identifiers Are Reverse-Domain Strings
All identifiers are in the format `is.workflow.actions.<name>`, lowercase alphanumeric and dots only. The `actionIdentifier` field has a regex constraint: `/^[a-z0-9.]+$/`. Always check `action_catalog.json` for valid identifiers.

### The Retry Loop Needs Plain Strings for Feedback
When the use case passes `lastFeedback` to the AI, it must be a human-readable string. Zod's `error.flatten()` gives a structured object — calling `JSON.stringify(..., null, 2)` on it is what turns it into readable feedback.

### Zundo Equality Function — Do Not Remove
```typescript
equality: (pastState, currentState) => Object.is(pastState.workflow, currentState.workflow)
```
This ref-equality check means Zundo only records a history entry when the `workflow` object reference changes — i.e., when a workflow mutation method is called. Removing this causes `isGenerating`, `error`, and `warnings` state changes to pollute the undo history.

### The `--env-file=.env` Flag
The backend `tsx` command includes `--env-file=.env` so environment variables are loaded without the `dotenv` package:
```json
"dev": "tsx watch --env-file=.env src/presentation/main.ts"
```
If `.env` doesn't exist, env vars fall back to the system environment. This matters for CI/CD.

### Filename Sanitization for Export
In `ExportShortcutUseCase.execute()`:
```typescript
const safeName = parsed.data.name.replace(/[^a-zA-Z0-9 _-]/g, "").trim();
const filename = `${safeName || "shortcut"}.shortcut`;
```
Special characters in workflow names are stripped. The fallback is `"shortcut.shortcut"`.

### MagicVariable's `Aggrandizements: []` Field
When serializing a MagicVariable to plist format, the `Aggrandizements: []` empty array field is **required** by Shortcuts.app. Omitting it causes import errors on Apple devices:
```typescript
return {
  WFSerializationType: mv.WFSerializationType,
  Value: {
    Type: mv.Value.Type,
    OutputUUID: mv.Value.OutputUUID,
    OutputName: mv.Value.OutputName,
    Aggrandizements: [],  // must be present, even when empty
  },
};
```

---

## 🛠️ Development Workflow

### Initial Setup (run once)
```bash
# 1. Install dependencies in both packages
cd backend  && npm install && cd ..
cd frontend && npm install && cd ..

# 2. Create backend env file
cp backend/.env.example backend/.env
# Edit backend/.env: set AI_PROVIDER and AI_API_KEY

# OR use mock mode (free, no API key):
echo "AI_PROVIDER=mock\nPORT=3000" > backend/.env
```

### Starting the App
```bash
make dev  # runs both servers concurrently
```
Frontend at http://localhost:5173, Backend at http://localhost:3000.

### Running Tests
```bash
make test           # all tests
make test-backend   # backend only (faster)
make test-frontend  # frontend only
```

### Verifying the Build
```bash
make build-frontend   # checks for TypeScript errors + Vite build
```

### Quick Backend Smoke Test (no browser needed)
```bash
curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Show a greeting notification"}' | jq .
```

---

## 📏 Code Conventions — Strict Rules

### TypeScript
| Rule | ✅ Do | ❌ Don't |
|------|------|--------|
| Strict mode | Always enabled in both packages | Disable `strict` |
| `any` | Use `unknown` and narrow it | Use `as any` unless absolutely necessary |
| Import extensions | No extensions in backend | Import `file.ts` explicitly |
| Backend imports | `import { Foo } from "../domain/models"` | `import { Foo } from "../domain/models.ts"` |
| Frontend imports | Follow bundler resolution, `.tsx`/`.ts` optional | — |
| Unused vars | `noUnusedLocals: true` in frontend tsconfig | Leave unused imports |

### Naming Conventions
| Entity | Convention | Examples |
|--------|-----------|---------|
| React components | PascalCase | `ActionNode`, `ParameterInspector` |
| Hooks / stores | camelCase with `use` prefix | `useWorkflowStore` |
| Use cases | PascalCase + `UseCase` suffix | `GenerateShortcutUseCase` |
| Port interfaces | PascalCase + `Port` suffix | `AIPort`, `SignerPort` |
| Zod schemas | PascalCase + `Schema` suffix | `WorkflowSchema` |
| Error classes | PascalCase + `Error` suffix | `UserInputError`, `GenerationError` |
| Test files | `.test.ts` co-located with source | `useCases.test.ts` |
| Env variables | `SCREAMING_SNAKE_CASE` | `AI_PROVIDER`, `AI_API_KEY` |
| Vite env vars | `VITE_` prefix | `VITE_API_URL` |

### React Component Rules
- **Functional components only** — no class components
- **No inline styles** — use Tailwind classes only
- **No raw `fetch()`** in components — use the store's async actions
- **No business logic** in components — orchestrate from the store

---

## ⚠️ Common Pitfalls — Read Before Editing

### Pitfall 1: Mock for `mockResolvedValue` vs `mockResolvedValueOnce`
When writing backend tests for the retry loop, **always** use `mockResolvedValue()`:
```typescript
// ✅ Correct — mock survives all 3 retry attempts
mockAI.generate = vi.fn().mockResolvedValue({ workflow: validWorkflow, warnings: [] });

// ❌ Wrong — mock exhausts after 1st call, 2nd call returns undefined
mockAI.generate = vi.fn().mockResolvedValueOnce({ workflow: validWorkflow, warnings: [] });
```

### Pitfall 2: Forgetting to Reset Zundo History in Tests
The Zundo temporal store persists between tests if not explicitly cleared:
```typescript
beforeEach(() => {
  useWorkflowStore.setState({ workflow: null /* ...all fields */ });
  useWorkflowStore.temporal.getState().clear();  // ← REQUIRED, not optional
});
```

### Pitfall 3: Editing `tsconfig.node.json` Incorrectly
`frontend/tsconfig.node.json` is for `vite.config.ts` only. It uses `composite: true` for project references. **Do NOT add `noEmit: true`** — it conflicts with `composite`. **Do NOT add `allowImportingTsExtensions`** without also setting `noEmit: true` (and that breaks composite). Leave this file alone unless the Vite build itself breaks.

### Pitfall 4: Adding `.ts` Extension to Backend Imports
The backend uses `"module": "Node16"` resolution. Do not add `.ts` extensions to imports:
```typescript
// ✅ Correct (tsx resolves this at runtime)
import { WorkflowSchema } from "../domain/models";

// ❌ Wrong — causes TypeScript compile errors in some configurations
import { WorkflowSchema } from "../domain/models.ts";
```

### Pitfall 5: Mutating Workflow Objects In-Place
Zustand + Zundo use reference equality to detect changes. Mutating an existing object won't trigger re-renders or create a new history entry:
```typescript
// ✅ Correct — creates a new workflow object
set(state => ({ workflow: { ...state.workflow!, actions: newActions } }));

// ❌ Wrong — mutates in-place, store won't detect change
const wf = get().workflow!;
wf.actions.push(newAction);  // mutation! no re-render
set({ workflow: wf });
```

### Pitfall 6: CSS Conflicts with React Flow
React Flow has its own CSS that must be imported. Do not override `.react-flow__*` classes globally in Tailwind base styles — it breaks the canvas layout.

### Pitfall 7: Not Cleaning Up Temp Files During Signer Failures
`ShortcutSigner.sign()` uses a `finally` block to always clean up temp files. If you add new temp files anywhere, use `finally` too — otherwise /tmp fills up if signing throws.

---

## 🚀 Recipes — Step-by-Step Implementation Guides

### Recipe 1: Adding a New AI Provider

1. **Open** `backend/src/infrastructure/anthropicClient.ts`
2. **Add** the new name to the `Provider` type:
   ```typescript
   type Provider = "anthropic" | "openrouter" | "requesty" | "mock" | "newprovider";
   ```
3. **Add** a new entry to `PROVIDER_CONFIG`:
   ```typescript
   newprovider: {
     baseURL: "https://api.newprovider.com/v1",
     defaultModel: "newmodel-v1",
     extraHeaders: { "X-Custom-Header": "value" },
   }
   ```
4. **Add** a case to `resolveProvider()` if needed
5. **Update** `backend/.env.example`:
   ```bash
   # AI_PROVIDER options: anthropic | openrouter | requesty | mock | newprovider
   ```
6. **Update** `docs/tech_doc.md` provider table

---

### Recipe 2: Adding a New Catalog Action

1. **Open** `backend/src/infrastructure/data/action_catalog.json`
2. **Add** the action entry:
   ```json
   {
     "id": "<new-uuid>",
     "name": "Set Clipboard",
     "identifier": "is.workflow.actions.setclipboard",
     "category": "Scripting",
     "parameters": [
       {
         "key": "WFInput",
         "label": "Content",
         "type": "text",
         "required": true
       }
     ]
   }
   ```
3. **Open** `frontend/src/presentation/utils/actionIcons.ts`
4. **Add** an icon mapping:
   ```typescript
   "is.workflow.actions.setclipboard": Clipboard,  // Lucide icon
   ```
5. **Test** that the action appears in the sidebar and the AI uses it correctly

---

### Recipe 3: Adding a New Parameter Type

1. **Update** `CatalogParameterSchema` in `backend/src/domain/models.ts`:
   ```typescript
   type: z.enum(["text", "number", "boolean", "magicVariable", "enum", "color"]),
   ```
2. **Update** `frontend/src/domain/types.ts` `CatalogParameter` interface to match
3. **Add** a render branch in `frontend/src/presentation/components/editor/ParameterInspector.tsx`:
   ```tsx
   case "color":
     return <ColorPicker value={value as string} onChange={handleChange} />;
   ```
4. **Add** test coverage in frontend/backend tests

---

### Recipe 4: Adding a New API Endpoint

1. **Create** `backend/src/presentation/routes/<name>.ts`:
   ```typescript
   import { Hono } from "hono";

   export const myRouter = new Hono();

   myRouter.post("/", async (c) => {
     // handler logic
     return c.json({ result: "..." });
   });
   ```
2. **Register** in `backend/src/presentation/main.ts`:
   ```typescript
   import { myRouter } from "./routes/my";
   app.route("/api/my", myRouter);
   ```
3. **Add** a method to `frontend/src/infrastructure/apiClient.ts`
4. **Add** a method to `frontend/src/application/workflowService.ts`
5. **Add** the async action to `frontend/src/presentation/store/workflowStore.ts`

---

### Recipe 5: Writing a New Backend Unit Test

```typescript
// backend/src/application/myThing.test.ts
import { vi, describe, it, expect, beforeEach } from "vitest";
import { MyUseCase } from "./myThing";
import type { AIPort } from "./interfaces";
import type { CatalogAction } from "../domain/models";

const validWorkflow = {
  name: "Test", icon: { glyph: 1, color: 1 },
  actions: [{ id: "11111111-1111-1111-1111-111111111111",
              actionIdentifier: "is.workflow.actions.notification",
              parameters: {} }],
};

const dummyCatalog: CatalogAction[] = [{
  id: "c1", name: "Show Notification",
  identifier: "is.workflow.actions.notification",
  category: "Notifications", parameters: [],
}];

// Use mockResolvedValue (not Once) so retries have a mock to use
const mockAI: AIPort = {
  generate: vi.fn().mockResolvedValue({ workflow: validWorkflow, warnings: [] }),
};

describe("MyUseCase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (mockAI.generate as ReturnType<typeof vi.fn>).mockResolvedValue({ workflow: validWorkflow, warnings: [] });
  });

  it("returns workflow on success", async () => {
    const useCase = new MyUseCase(mockAI, dummyCatalog);
    const result = await useCase.execute("my prompt");
    expect(result.workflow.name).toBe("Test");
    expect(mockAI.generate).toHaveBeenCalledOnce();
  });
});
```

---

### Recipe 6: Resetting a Polluted Git Index

If `git status` shows thousands of files from `node_modules` or `dist`:

```bash
# Step 1: Make sure .gitignore exists and is correct
cat .gitignore   # should contain node_modules/, dist/, .env, *.tsbuildinfo

# Step 2: Remove everything from the index
git rm -r --cached .

# Step 3: Re-add only what .gitignore allows
git add .

# Step 4: Verify the count looks reasonable (should be ~20-50 source files)
git status --short | wc -l

# Step 5: If node_modules/.package-lock.json still shows as staged deletion
git restore --staged backend/node_modules frontend/node_modules

# Step 6: Commit
git commit -m "chore: fix git tracking - remove node_modules from history"
```

---

## 🔍 Debugging Guide

### Issue: Backend not picking up `.env` changes
**Cause:** `tsx watch` doesn't auto-reload on `.env` changes.
**Fix:** Kill the server (`Ctrl+C`) and run `make dev` again.

### Issue: AI generates invalid action identifiers
**Cause:** The AI hallucinated an identifier not in `action_catalog.json`.
**Behavior:** The retry loop catches this and passes the error back to the AI (up to 3 attempts).
**Fix if persistent:** Add the identifier to `action_catalog.json` or improve the system prompt in `docs/prompt.md`.

### Issue: Export fails with "Signing Error"
**Cause:** The OS is not macOS, or Shortcuts.app is not installed.
**Expected behavior:** Falls back gracefully to serving the unsigned plist with `X-Shortcut-Signed: false` header.
**Note:** On Linux/CI, signing will always fail — this is expected and handled.

### Issue: Undo records every state change, including `isGenerating`
**Cause:** The `equality` function was removed or changed in `workflowStore.ts`.
**Fix:** Restore:
```typescript
equality: (pastState, currentState) => Object.is(pastState.workflow, currentState.workflow),
```

### Issue: `tsconfig.node.json` TypeScript errors
**Cause:** Incorrect combination of `allowImportingTsExtensions`, `noEmit`, and `composite`.
**Fix:** Leave `tsconfig.node.json` as it is. It's for `vite.config.ts` only and must use `composite: true`. Do not add `noEmit: true` (breaks composite) or `allowImportingTsExtensions` without `noEmit`.

### Issue: React Flow nodes overlap after adding actions
**Expected behavior:** Dagre layout is recomputed when a new action is `addAction()`'d, and nodes should auto-space.
**If not working:** Check that `Editor.tsx` re-runs the Dagre layout function whenever `workflow.actions` changes (it should be in a `useMemo` or `useEffect` on the `actions` dependency).

### Issue: Frontend TypeScript errors after adding a new Zod field backend-side
**Required:** Manually mirror the change in `frontend/src/domain/types.ts`. The types are not auto-generated.

---

## 🧪 Test Cheat Sheet

```bash
# Run all tests and see results
make test

# Run in watch mode (re-runs on file save)
cd backend  && npx vitest           # watch mode
cd frontend && npx vitest           # watch mode

# Run a specific test file
cd backend  && npx vitest src/application/generateUseCase.test.ts
cd frontend && npx vitest src/presentation/store/workflowStore.test.ts

# Run tests with coverage
cd backend  && npx vitest run --coverage
cd frontend && npx vitest run --coverage
```

---

## 📦 Dependencies — When to Add, When Not to

### Backend
| For... | Use |
|-------|-----|
| New HTTP utility | `hono` built-ins first; then a npm package |
| New Zod validator | Already installed — just add to `models.ts` |
| New external API | `openai` SDK (compatible with most AI APIs) |
| UUIDs | `uuid` (already installed) |
| File system | Node built-ins (`fs`, `os`, `path`) |
| Binary formats | Check `bplist-creator` first |

### Frontend
| For... | Use |
|-------|-----|
| New icon | `lucide-react` (already installed) |
| New canvas element | `@xyflow/react` (React Flow, already installed) |
| New animation | Tailwind `transition-*` / `animate-*` |
| Date formatting | Native `Intl.DateTimeFormat` |
| Class merging | `cn()` utility in `utils/cn.ts` |

---

## 🌐 CORS and Headers Reference

CORS is configured in `main.ts`. In development, all origins (`*`) are allowed. In production, only `FRONTEND_ORIGIN` is allowed.

**Custom response headers from the export route:**

| Header | Values | Frontend reads it? |
|--------|--------|-------------------|
| `X-Shortcut-Signed` | `"true"` / `"false"` | ✅ — decides whether to show "unsigned" warning |
| `X-Shortcut-Warning` | Human-readable string | ✅ — shown as `exportWarning` banner |

These headers are explicitly listed in `exposeHeaders` in the CORS config — without this, the browser would block `response.headers.get()` for them.

---

## 🚦 Quick Reference Commands

```bash
# Start everything
make dev

# Test
make test

# Offline mode (no API key needed)
echo "AI_PROVIDER=mock\nPORT=3000" > backend/.env
make dev

# Smoke test backend
curl http://localhost:3000/health
curl http://localhost:3000/api/catalog | jq '. | length'  # should output 33
curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Show a notification"}' | jq .workflow.name

# Build production frontend
make build-frontend

# Check git is clean
git status --short | wc -l  # should be ~0-30 lines

# Commit all changes
git add -A && git commit -m "feat: <description>"
```

---

> 🧠 **Golden rule:** When uncertain about where code belongs, ask: "Is this business logic (Application layer), data shape (Domain), external interaction (Infrastructure), or user-facing display (Presentation)?" ShortcutForge's architecture is clean — keep it that way.
