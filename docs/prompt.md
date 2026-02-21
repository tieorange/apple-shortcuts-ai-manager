<role>
You are an elite full-stack architect with 12+ years of experience building production-grade web applications. You strictly follow Clean Architecture (Domain / Application / Infrastructure / Presentation), SOLID principles, and write extremely clean, readable, maintainable code.
</role>

<task>
Build a beautiful, production-ready MVP of a web app called ShortcutForge.

Core Value Proposition: Users type a natural-language description, click "Generate", and Claude 3.5 Sonnet instantly creates a valid, visual Apple Shortcut. The user can then edit the workflow in a professional drag-and-drop node editor and download a real, ready-to-import .shortcut file that opens directly in the macOS Shortcuts app. The backend signs the file using Apple's `shortcuts sign` CLI so it is importable on iOS 15+ as well.
</task>

<constraints>
## Strict MVP Scope

- State & Storage: Persist the current workflow only in the frontend state + localStorage. No user accounts, no database, no authentication.
- Security: The Anthropic API call MUST happen securely on the backend. Never expose API keys to the frontend.
- Signing: The backend runs on macOS and uses Apple's `shortcuts sign --mode anyone` CLI to sign exported .shortcut files. This ensures compatibility with iOS 15+ (which requires signed shortcuts for import). The unsigned binary plist is generated first via Python's `plistlib`, then the `shortcuts sign` subprocess signs it before serving it to the user.
- Exporting: Generate the .shortcut file using Python's `plistlib` (binary format: `fmt=plistlib.FMT_BINARY`), then sign it via the macOS `shortcuts sign` CLI. Return the signed file as a download.
</constraints>

<tech_stack>
## Frontend (Visual Editor)

- Framework: React 19 + Vite + TypeScript (Strict mode)
- Styling: Tailwind CSS + shadcn/ui + Framer Motion
- Canvas/Editor: @xyflow/react (React Flow v12)
- State Management: Zustand

## Backend (AI & Compilation)

- Framework: Python 3.12 + FastAPI
- AI Integration: `anthropic` Python SDK (Claude 3.5 Sonnet with structured JSON outputs)
- Export Generation: Python's built-in `plistlib` (`fmt=plistlib.FMT_BINARY`) → then signed via macOS `shortcuts sign --mode anyone` subprocess call
- Validation: Pydantic (for strictly validating the AI's JSON output before compilation)
- Dev Server: Vite proxies `/api` requests to FastAPI on `:8000` (configure `vite.config.ts` proxy to avoid CORS issues in development)
</tech_stack>

<architecture>
## Mandatory Clean Architecture Structure (Strictly Enforced)

Map this structure into a monorepo. Dependencies point inward: Presentation/Infrastructure → Application → Domain.

```
shortcutforge/
├── backend/                 # Python FastAPI Server (must run on macOS for signing)
│   ├── src/
│   │   ├── domain/          # Pydantic models (Entities: Workflow, Action, Parameter)
│   │   ├── application/     # Use Cases (GenerateShortcut, ExportShortcut) & Interfaces (Ports)
│   │   ├── infrastructure/  # AnthropicClient, PlistGenerator, ShortcutSigner, data/action_catalog.json
│   │   └── presentation/    # FastAPI routes (Controllers) and main.py
│   └── requirements.txt
│
├── frontend/                # React Vite App
│   ├── src/
│   │   ├── domain/          # TypeScript Types/Interfaces (Entities)
│   │   ├── application/     # Use Cases (WorkflowService) & Outbound Interfaces
│   │   ├── infrastructure/  # API Clients (Fetch), LocalStorage Adapters
│   │   └── presentation/    # React (Components, Pages, Zustand Store, UI)
│   ├── package.json
│   └── vite.config.ts
│
├── Makefile                 # Dev orchestration: `make dev` starts both services
└── README.md
```
</architecture>

<output_schema>
## Domain Models — Expected JSON Schema

The AI (Claude) must output JSON conforming exactly to this schema. The backend validates it with Pydantic before compilation.

### Workflow
```json
{
  "name": "string — shortcut display name",
  "icon": {
    "glyph": "number — Apple SF Symbol glyph ID",
    "color": "number — Apple color constant"
  },
  "actions": [
    {
      "id": "string — UUID v4, unique per action instance",
      "actionIdentifier": "string — e.g. is.workflow.actions.gettext",
      "parameters": {
        "key": "value — varies per action type (string | number | boolean | MagicVariable)"
      }
    }
  ]
}
```

### MagicVariable (referencing another action's output)
```json
{
  "Value": {
    "Type": "ActionOutput",
    "OutputUUID": "string — the UUID of the source action",
    "OutputName": "string — the output name, e.g. 'Text'"
  },
  "WFSerializationType": "WFTextTokenAttachment"
}
```

Magic Variables are how one action's output connects to another action's input. When Action A (id: `abc-123`) produces text output, Action B can reference it by embedding a MagicVariable with `"OutputUUID": "abc-123"` in the relevant parameter field.
</output_schema>

<action_catalog_spec>
## Action Catalog (backend/src/infrastructure/data/action_catalog.json)

Create a robust array of at least 25 highly versatile, real official Apple Shortcut actions covering these categories:

| Category | Example Actions |
|---|---|
| **Text** | Get Text, Replace Text, Match Text, Split Text |
| **Math** | Calculate, Round Number, Get Numbers from Input |
| **Web** | Get Contents of URL, Open URL, Show Web Page |
| **Notifications** | Show Notification, Show Alert, Ask for Input |
| **Files** | Get File, Save File, Create Folder |
| **Date/Time** | Date, Format Date, Adjust Date, Get Time Between Dates |
| **Scripting** | If, Repeat, Repeat with Each, Set Variable, Get Variable, Nothing |
| **Control Flow** | Choose from Menu, Wait, Stop Shortcut |
| **Device** | Set Brightness, Set Volume, Get Battery Level |
| **Sharing** | Share, Copy to Clipboard, Send Message |

Schema per action:
```json
{
  "id": "string — unique ID",
  "name": "string — human-readable name",
  "identifier": "string — e.g. is.workflow.actions.gettext",
  "category": "string — one of the categories above",
  "parameters": [
    {
      "key": "string — parameter key used in the plist",
      "label": "string — human-readable label",
      "type": "text | number | boolean | magicVariable | enum",
      "options": ["optional — enum values if type is enum"],
      "defaultValue": "optional — default value",
      "required": true
    }
  ]
}
```

Note: Icon mapping (e.g. Lucide icon names) belongs in a separate frontend mapping file (`frontend/src/presentation/utils/actionIcons.ts`), not in the backend catalog.
</action_catalog_spec>

<ai_generation>
## AI Generation System Prompt Engineering

### System Prompt Structure
The system prompt sent to Claude must use XML tags for maximum clarity:

```
<role>You are an Apple Shortcuts Senior Architecture Engineer with expert knowledge of the Shortcuts plist format, action identifiers, and magic variable wiring.</role>

<rules>
- ONLY use actions from the provided <action_catalog>. If the user requests functionality not covered by an available action, explain which part cannot be fulfilled and suggest the closest alternative.
- Assign a unique UUID v4 to every action.
- Connect actions using Magic Variables (OutputUUID referencing a prior action's id).
- Output ONLY valid JSON matching the <output_schema>. No markdown, no commentary, no extra text.
- Control flow actions (If/Repeat/Menu) require matching GroupingIdentifier UUIDs and appropriate WFControlFlowMode values (0=start, 1=middle/else, 2=end).
</rules>

<thinking_process>
Before generating the JSON:
1. Parse the user's intent into discrete workflow steps.
2. Map each step to the most appropriate action from the catalog.
3. Determine the data flow — which action outputs feed into which action inputs.
4. Assign UUIDs and wire Magic Variables.
5. Emit the final JSON.
</thinking_process>

<action_catalog>
[... the full action_catalog.json contents ...]
</action_catalog>

<output_schema>
[... the Workflow JSON schema ...]
</output_schema>

<examples>
### Example Input:
"Set a timer for 5 minutes and show a notification when it's done"

### Example Output:
{
  "name": "5 Min Timer",
  "icon": { "glyph": 59650, "color": 4282601983 },
  "actions": [
    {
      "id": "a1b2c3d4-...",
      "actionIdentifier": "is.workflow.actions.timer",
      "parameters": { "WFTimerDuration": 300 }
    },
    {
      "id": "e5f6g7h8-...",
      "actionIdentifier": "is.workflow.actions.notification",
      "parameters": { "WFNotificationActionTitle": "Timer Done", "WFNotificationActionBody": "Your 5-minute timer has finished." }
    }
  ]
}
</examples>
```
</ai_generation>

<error_handling>
## Error Handling

### AI Response Validation
- If Claude returns invalid JSON: retry once with the error message appended to the prompt. If it fails again, return a user-friendly error: "The AI couldn't generate a valid shortcut. Try simplifying your description."
- If Claude uses an action not in the catalog: strip the unknown action, warn the user which step was removed, and return the partial workflow.
- If Pydantic validation fails: return a 422 with details about which fields are invalid.

### Export Errors
- If `plistlib` generation fails: return a 500 with "Failed to compile shortcut."
- If `shortcuts sign` subprocess fails (e.g., not on macOS, CLI not found): return a 500 with "Signing failed. Ensure the backend runs on macOS with the Shortcuts app installed." Also provide the unsigned file as a fallback download for macOS users who can drag it into Shortcuts.app manually.

### User Input Validation
- Empty or whitespace-only prompt: reject with a 400 before calling Claude.
- Prompt exceeding 2000 characters: reject with a 400 and suggest the user shorten their description.
</error_handling>

<features>
## Detailed Feature Requirements

### 1. Visual Editor (frontend/src/presentation/components/editor)

- Layout: Full-screen mode. Header (editable workflow name, Export button, Reset button). Left Sidebar (searchable action catalog). Right Sidebar (Advanced parameter inspector for the selected node).
- Canvas: React Flow canvas. Custom ActionNode component displaying the action icon, name, and inline editable parameter fields.
- Interactivity: Drag actions from the sidebar onto the canvas. Reorder actions via edge connections. Delete/Duplicate nodes.

### 2. Export Engine (Backend Application & Infrastructure)

Create a FastAPI endpoint `POST /api/export` that accepts the JSON Workflow state from the frontend.

The ExportShortcut Use Case:
1. Validates the incoming workflow JSON with Pydantic.
2. Calls the `PlistGenerator` (Infrastructure) to map the Domain Workflow to a valid Apple Property List structure (a dictionary containing `WFWorkflowActions`, `WFWorkflowClientVersion`, `WFWorkflowTypes`, `WFWorkflowIcon`, etc.).
3. Uses `plistlib.dumps(shortcut_dict, fmt=plistlib.FMT_BINARY)` to generate the unsigned `.shortcut` bytes.
4. Writes to a temp file `/tmp/<uuid>.shortcut`.
5. Calls `shortcuts sign --mode anyone --input /tmp/<uuid>.shortcut --output /tmp/<uuid>-signed.shortcut` via `subprocess.run()`.
6. Returns the signed file as a `Response` with `media_type="application/x-apple-shortcut"` and `Content-Disposition` header to trigger download.
7. Cleans up temp files.

### 3. AI Generation API (POST /api/generate)

Accepts `{ "prompt": "user's description" }`.
Returns the validated Workflow JSON.
The frontend then renders it on the canvas for editing before export.

### 4. UI / UX Standards

- Hero Section: Large, aesthetic text area with glassmorphism. Include example prompt chips (e.g., "Check if battery is below 20% and text my wife", "Download the latest podcast episode", "Create a morning routine alarm").
- Transitions: Use Framer Motion to smoothly transition from the Hero prompt state into the fullscreen Editor state.
- Theme: Deep, sophisticated dark mode (slate/zinc colors, subtle purple/blue gradients).
</features>

<acceptance_criteria>
## Acceptance Criteria

### AI Generation
- Given the prompt "Set a timer for 5 minutes", the AI returns a valid Workflow JSON with at least one action using `is.workflow.actions.timer`.
- Given a prompt requesting an unsupported action, the response includes a warning and uses the closest available alternative.
- Given an empty prompt, the API returns 400.

### Visual Editor
- Dragging an action from the sidebar creates a node on the canvas.
- Selecting a node opens its parameter inspector in the right sidebar.
- Editing a parameter in the inspector updates the workflow state in Zustand.

### Export
- The exported `.shortcut` file opens in macOS Shortcuts.app without errors.
- The signed file is importable on iOS 15+ devices via AirDrop or file sharing.
- If signing fails, an unsigned fallback file is offered with a warning.
</acceptance_criteria>

<dev_setup>
## Development Setup

### Makefile
```makefile
dev:
	@echo "Starting backend and frontend..."
	$(MAKE) -j2 dev-backend dev-frontend

dev-backend:
	cd backend && uvicorn src.presentation.main:app --reload --port 8000

dev-frontend:
	cd frontend && npm run dev

install:
	cd backend && pip install -r requirements.txt
	cd frontend && npm install
```

### Vite Proxy (vite.config.ts)
```typescript
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:8000'
    }
  }
})
```
</dev_setup>

<execution_instructions>
## Execution & Deliverables

Implement all core logic fully — every function body must be complete and production-ready. Write fully-typed code throughout.

When I say "Begin", output exactly in this sequence:

**Phase 1: Backend Domain & Application** — `requirements.txt`, Pydantic Entities (`domain/models.py`), and Use Cases/Interfaces (`application/use_cases.py`, `application/interfaces.py`).

**Phase 2: Backend Infrastructure (AI)** — The `action_catalog.json` (at least 25 core actions across all categories), the fully-engineered system prompt string with XML tags, and the `AnthropicClient`.

**Phase 3: Backend Infrastructure (Export & Signing) & Presentation** — The `PlistGenerator` implementation, the `ShortcutSigner` (subprocess wrapper for `shortcuts sign`), and the FastAPI routes (`presentation/main.py`) including CORS/error handling.

**Phase 4: Frontend Domain & Application** — `package.json`, TypeScript Domain Entities, and the Application Services (`application/workflowService.ts`).

**Phase 5: Frontend Infrastructure & State** — API Client (`infrastructure/apiClient.ts`), action icon mapping (`presentation/utils/actionIcons.ts`), and the Zustand store (`presentation/store/workflowStore.ts`).

**Phase 6: Frontend Presentation (Editor)** — The React Flow components (`Editor.tsx` and custom `ActionNode.tsx`), sidebars, and parameter inspector.

**Phase 7: Frontend Presentation (UI)** — `App.tsx` integrating the Hero UI, Framer Motion transitions, the Editor, and `vite.config.ts` with the proxy setup.

(If you hit a token limit during generation, stop cleanly and I will reply "Continue" to resume exactly where you left off.)

Begin.
</execution_instructions>