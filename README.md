# ⚡️ ShortcutForge

> ✨ Describe an Apple Shortcut in plain English → 🤖 AI generates it → ✏️ edit it visually → 📥 download a signed `.shortcut` file.

## 🥞 Stack

| Layer | Tech |
|---|---|
| 🎨 Frontend | React 19 + Vite + TypeScript + Tailwind CSS + React Flow |
| ⚙️ Backend | Hono (Node.js) + TypeScript + Zod |
| 🧠 AI | `openai` SDK — works with Anthropic, OpenRouter, Requesty.ai |
| 📦 Export | `bplist-creator` (binary plist) + `shortcuts sign` macOS CLI |

## 🛠 Prerequisites

- 🟢 **Node.js 20+**
- 🍎 **macOS** with **Shortcuts.app** installed (required for signing exported files)
- 🔑 An API key from one of: [Anthropic](https://console.anthropic.com/), [OpenRouter](https://openrouter.ai/keys), or [Requesty.ai](https://app.requesty.ai/)

## 🚀 Setup

```bash
# 1. Clone and install 📦
git clone <repo>
make install

# 2. Configure the backend ⚙️
cp backend/.env.example backend/.env
# Edit backend/.env — set AI_PROVIDER and AI_API_KEY 🔑

# 3. Start dev servers 🏃
make dev
```

- 🎨 Frontend: http://localhost:5173
- ⚙️ Backend: http://localhost:3000
- 💚 Health check: http://localhost:3000/health

## 🤖 AI Provider Configuration

✏️ Edit `backend/.env`:

| Variable | Description | Default |
|---|---|---|
| `AI_PROVIDER` | `anthropic` \| `openrouter` \| `requesty` | `anthropic` |
| `AI_API_KEY` | API key for the chosen provider | required |
| `AI_MODEL` | Model override (see `.env.example`) | per-provider default |

- 🧠 **Anthropic**: `claude-3-5-sonnet-20241022`
- 🧠 **OpenRouter**: `anthropic/claude-3.5-sonnet`
- 🧠 **Requesty.ai**: `anthropic/claude-3-5-sonnet-20241022`

## 🎮 Usage

1. 🌐 Open http://localhost:5173
2. 💬 Type a natural-language description (e.g. *"Check battery, if below 20% text my wife"*)
3. ✨ Click **Generate** or press ⌘↵
4. 🏗 Edit nodes on the canvas and parameters in the right sidebar
5. 🖱 Drag actions from the left sidebar to add more steps
6. 📥 Click **Export .shortcut** to download the signed file
7. 📱 Open in macOS Shortcuts.app or import on iOS 15+

## 🏛 Architecture

🏗 Clean Architecture monorepo:

```
shortcutforge/
├── backend/src/ ⚙️
│   ├── domain/         Zod schemas (Workflow, Action, Icon…)
│   ├── application/    Use cases + port interfaces
│   ├── infrastructure/ AIClient, PlistGenerator, ShortcutSigner, action_catalog.json
│   └── presentation/  Hono routes (main.ts)
└── frontend/src/ 🎨
    ├── domain/         TypeScript types
    ├── application/    WorkflowService + port interfaces
    ├── infrastructure/ ApiClient (fetch)
    └── presentation/  React components, Zustand store, Tailwind styles
```
