<div align="center">

# Smart Zero

**Smart Digital Whiteboard & AI-Native Visual Learning Workspace**

Draw, diagram, collaborate, and learn complex concepts through evolving, verified visual states on an infinite canvas.

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.0.0-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.0-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-3.0-6E9F18?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev/)
[![Powered by Excalidraw](https://img.shields.io/badge/Canvas-Excalidraw-6965DB?style=flat-square)](https://excalidraw.com/)

[Quick Start](#-quick-start) · [Architecture](#-architecture) · [Capabilities](#-capabilities) · [Commands](#-built-in-slash-commands) · [Project Structure](#-project-structure)

</div>

---

## ✨ Overview

**Smart Zero** combines a full-featured **digital whiteboard** with an **AI-native visual teaching engine** and **collaborative classroom workspace**.

Instead of answering questions with static walls of text, Smart Zero compiles concepts into an **authoritative semantic world**, verifies invariants at every step, computes deterministic geometry, and animates state transitions directly on the canvas.

---

## 🧩 Capabilities

| Area | Highlights |
| --- | --- |
| **Smart Digital Whiteboard** | Infinite Excalidraw canvas with Liquid Glass UI, keyboard-driven tools (`V`, `H`, `R`, `D`, `O`, `A`, `L`, `P`, `T`, `E`, `F`), grouping, alignment, layer ordering, and export (PNG / SVG / `.excalidraw`). |
| **Authoritative Semantic World** | Immutable step-by-step state timeline where AI reasons about *meaning* while deterministic layout engines compute coordinates—preventing overlapping nodes or broken pointers. |
| **Visual Lesson Playback & Inspector** | Scrub, play/pause, and step through lessons with `Analyze` (state diffs), `Explain` (causal rationale), `Code` (multi-language line sync), and `Practice` tabs. |
| **Counterfactual "What-If" Branches** | Fork active lessons to test modified weights or parameters in an isolated branch, then return to the main timeline without losing progress. |
| **Smart Zero ORB & Voice 3.0** | Interactive WebGL floating orb (`IDLE`, `LISTENING`, `THINKING`, `SPEAKING`) paired with optional local neural TTS (`smart-zero-voice/`) and automatic visual-only fallback. |
| **Classrooms & Notebooks** | Teacher studio, lesson authoring, live student monitoring, and persistent notebooks backed by the Node/WebSocket server (`server/`). |

---

## 🏗 Architecture

Smart Zero enforces a strict **4-layer separation** between semantic truth and canvas rendering:

```mermaid
flowchart LR
    Q["Learner Prompt / Slash Command"] --> L1
    subgraph Core["4-Layer Teaching Pipeline"]
        direction TB
        L1["1. Semantic World\nAuthoritative entities, invariants & causal diffs"]
        L2["2. Teaching Moments\n1-to-1 step timeline & local follow-ups"]
        L3["3. Visual Composition\nDeterministic graph, tree & array layout"]
        L4["4. Excalidraw Canvas\nSmooth transitions, reconciliation & direct editing"]
        L1 --> L2 --> L3 --> L4
    end
    L4 --> I["Contextual Inspector\nAnalyze · Explain · Code · Practice"]
    L4 --> V["Voice 3.0 & WebGL Orb\nChatterbox-Turbo / Web Speech"]
```

- **Zero Coordinate Hallucination**: AI emits semantic operations; layout engines calculate positions.
- **0ms Local Detours**: Follow-ups like *"Why did node C update?"* resolve directly from the active teaching moment without regenerating the lesson.
- **Zero Machine ID Leakage**: Internal identifiers are automatically sanitized into clean human-readable terms in text and speech.

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** `>= 18.0.0` (v20+ recommended)
- **Yarn Classic** `1.22.22` (`npm install -g yarn`)
- **Optional:** NVIDIA Build API key (`NVIDIA_API_KEY`) for live Nemotron lessons, and Python 3.10+ for local neural TTS

### 1. Clone & Install

```bash
git clone https://github.com/Venkatesh-Karthik/dsa.git
cd dsa
yarn install
```

### 2. Configure Environment

```powershell
# Windows (PowerShell)
Copy-Item .env.example .env
```

```bash
# macOS / Linux
cp .env.example .env
```

Add your API key in `.env` (or run without a key using deterministic local teaching and mock lessons):

```env
NVIDIA_API_KEY=nvapi-your-key-here
NVIDIA_MODEL=nvidia/nemotron-3-ultra-550b-a55b
```

### 3. Run the App

```bash
yarn start
```

Open **`http://localhost:3000`** in your browser.

---

## 🛠 Development, Testing & Build

```bash
yarn start                 # Start Vite dev server (http://localhost:3000)
yarn test:typecheck        # Run TypeScript type checks across the monorepo
yarn test:app --watch=false # Run Vitest unit & integration suites
yarn lint                  # Run ESLint
yarn build                 # Build workspace packages + production bundle (codenora-app/build)
yarn start:production      # Preview production bundle on http://localhost:5001
```

---

## 🎙 Optional: Local Voice Microservice (`smart-zero-voice/`)

Smart Zero supports offline neural text-to-speech via **Chatterbox-Turbo** on port `5005` with zero external TTS keys. If offline, the app seamlessly stays in visual-only mode.

<details>
<summary>Setup & launch instructions for <code>smart-zero-voice/</code></summary>

```powershell
# 1. Create virtual environment & install dependencies
cd smart-zero-voice
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt

# 2. Launch from repo root (Windows PowerShell)
.\smart-zero-voice\start_voice_service.ps1
```

Or on macOS / Linux:

```bash
cd smart-zero-voice
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python server.py
```

Health check: `http://127.0.0.1:5005/health`

</details>

---

## ⌨ Built-In Slash Commands

Type `/` in the bottom composer dock for deterministic canvas structures, mutations, and playback controls:

<details>
<summary>View all slash commands (Structure Creation, Transformations, Inspection & Playback)</summary>

| Category | Command | Description / Example |
| --- | --- | --- |
| **Structures** | `/array <items>` | `/array [4, 8, 15, 16, 23, 42]` |
| | `/linked-list <items>` | `/linked-list [10, 20, 30]` |
| | `/stack <items>` | `/stack [10, 20, 30]` |
| | `/queue <items>` | `/queue [10, 20, 30]` |
| | `/tree <items>` | `/tree [50, 30, 70, 20, 40]` |
| | `/avl <items>` | `/avl [30, 20, 10]` |
| | `/heap <min\|max> <items>` | `/heap min [15, 10, 20, 8, 25]` |
| | `/graph <edges>` | `/graph A-B:4 A-C:2 B-D:5` |
| | `/matrix <rows> <cols>` | `/matrix 3 3` |
| **Mutations** | `/insert <val>` · `/delete <val>` | Insert or remove value in active structure |
| | `/push <val>` · `/pop` | Push onto stack or pop from stack / heap |
| | `/rotate <left\|right>` | Perform tree rotation (`/rotate right`) |
| | `/reverse` | Reverse active array or linked list |
| | `/edge <src> <tgt> <wt>` | Create or update graph edge (`/edge C D 1`) |
| **Playback** | `/teach` · `/explain` · `/why` · `/trace` | Invoke AI explanation or open step diff |
| | `/play` · `/pause` · `/next` · `/prev` · `/speed <val>` | Control lesson timeline playback |
| | `/dev` or `/debug` | Toggle diagnostic overlays |

</details>

---

## 📁 Project Structure

```text
smart-zero-monorepo/
├── package.json                 # Yarn workspace root & monorepo scripts
├── vitest.config.mts            # Vitest + JSDOM + canvas mock config
├── .env.example                 # Environment template
├── codenora-app/                # Main Smart Zero React/Vite application
│   ├── ai/                      # Semantic world, layout, commands, backend & voice
│   ├── components/              # Whiteboard HUD, Inspector, Tools Palette & WebGL Orb
│   ├── src/                     # Homepage experience, shell, auth & whiteboard classroom
│   └── tests/                   # Unit & integration test suites
├── server/                      # Backend API, SQLite DB & WebSocket collaboration server
├── smart-zero-voice/            # Optional Python FastAPI + Chatterbox-Turbo TTS service
├── packages/                    # Core Excalidraw workspace packages
│   ├── common/
│   ├── element/
│   └── excalidraw/
└── tests/                       # Shell & whiteboard integration tests
```

---

## 🧰 Troubleshooting & Security

<details>
<summary>Common fixes & security model</summary>

- **Install errors (`yarn install`):** Use Node.js 18+ and Yarn Classic (`1.22.x`), or run `yarn clean-install`.
- **Voice service unreachable:** Voice is optional; verify `http://127.0.0.1:5005/health` if running `smart-zero-voice/`.
- **Port 3000 in use:** Set `VITE_APP_PORT=3001` in `.env` and restart `yarn start`.
- **API key security:** `NVIDIA_API_KEY` and `OPENROUTER_API_KEY` are read strictly server-side by the Vite backend plugin and are never bundled into client JavaScript.

</details>

---

<div align="center">

Built with [Excalidraw](https://github.com/excalidraw/excalidraw), [NVIDIA NIM](https://build.nvidia.com/), and [Chatterbox-Turbo](https://github.com/resemble-ai/chatterbox).

</div>
