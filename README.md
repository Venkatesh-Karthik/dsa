<div align="center">

# DSA Notebook

**MCP-First Interactive DSA Whiteboard**

An Excalidraw-style infinite whiteboard exposing live, stateful Data Structures and Algorithms components over the **Model Context Protocol (MCP)**.

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/Protocol-MCP%20(STDIO%20%2B%20HTTP)-10b981?style=flat-square)](https://modelcontextprotocol.io/)
[![Powered by Excalidraw](https://img.shields.io/badge/Canvas-Excalidraw-6965DB?style=flat-square)](https://excalidraw.com/)

[Quick Start](#-quick-start) · [MCP Setup Guide](./docs/MCP_SETUP.md) · [Available Tools](#-mcp-tools-first-vertical-slice) · [Architecture](#-architecture)

</div>

---

## Overview

**DSA Notebook** turns an infinite Excalidraw whiteboard into a live, stateful DSA workspace shared between people and external AI agents:

- **MCP-First, Zero API Keys Required:** Connect Claude Desktop, Claude Code, Gemini CLI, or Cursor via **STDIO** or **Streamable HTTP** (`/mcp`). Your connected agent acts as an interactive visual teacher using DSA Notebook's shared components.
- **Step-by-Step AI Teaching Sessions:** Structured lessons pair explanations with canonical DSA checkpoints (`create_learning_session`, `add_learning_step`), semantic diffs (*"What changed"*), and student controls for **Previous**, **Next**, **Replay**, **Pause/Resume**, and explicit step/lesson reset.
- **Digital DSA Rough Book (Component Library):** Open the collapsible **DSA Components** drawer to drag-and-drop (or keyboard-insert) interactive Arrays, Array Elements, Pointers, and Variables directly onto the canvas—built on the exact same `DsaStateEngine` that AI agents control over MCP.
- **Three Unified Interaction Styles:** Seamlessly switch between **Teach**, **Practice**, and **Collaborate** on one shared canvas without losing edits or freehand notes.

---

## Quick Start

### 1. Install & Build MCP STDIO Bridge
```bash
yarn install
yarn build:mcp
```

### 2. Run DSA Notebook
```bash
yarn start
```
Open **`http://localhost:3001`** (default `VITE_APP_PORT=3001` in `.env.development`). You land directly on the **DSA Notebook** whiteboard with an **MCP Ready** button in the top-right header where you can copy connection configs for your AI client.

### 3. Connect an External AI Agent
See **[docs/MCP_SETUP.md](./docs/MCP_SETUP.md)** for copy-paste configs for **Claude Desktop**, **Claude Code**, **Gemini CLI**, **Cursor**, and **Streamable HTTP** (`http://localhost:3001/mcp`).

---

## MCP Tools & Resources

- **Arrays:** `create_array`, `get_array`, `update_array_element`, `insert_element`, `remove_element`, `swap_elements`
- **Semantic Pointers:** `create_pointer`, `move_pointer`, `remove_pointer`
- **Variables:** `create_variable`, `set_variable`
- **Comparisons & Highlights:** `compare_elements`, `highlight_elements`, `clear_highlights`
- **Learning Sessions & Guided Teaching:** `create_learning_session`, `add_learning_step`, `get_learning_session`, `go_to_learning_step`, `next_learning_step`, `previous_learning_step`, `update_learning_explanation`, `get_learning_progress`
- **State & Session Inspection:** `get_canvas_state`, `list_structures`, `list_sessions`
- **MCP Resources:** `dsa://canvas/state`, `dsa://sessions`, `dsa://learning/session`

---

## Architecture

1. **Canonical DSA & Learning Session Models (`server/dsa/`):**
   - `dsaStateModel.ts` — Coordinate-free state engine projecting into `codenora-app/ai/semantic-world.ts`.
   - `learningSessionModel.ts` — Step checkpoints, semantic diffs, and student edit preservation (`initialSnapshot` vs `currentSnapshot`).
2. **Live Bridge & MCP Transports (`server/mcp/`):**
   - `dsaMcpServer.ts` — Official `@modelcontextprotocol/sdk` server exposing all 25 tools and 3 resources with Zod validation.
   - `httpTransport.ts` — Streamable HTTP endpoint at `/mcp`.
   - `stdioEntry.ts` — Bundled to `dist/mcp-stdio.mjs`, forwarding calls over `/api/mcp-bridge/execute`.
   - `dsaBridgeHub.ts` — Multi-session WebSocket hub (`/ws/mcp`) keeping browser tabs and MCP clients synchronized.
3. **Whiteboard UI, Component Palette & Lesson Card (`codenora-app/src/dsa-mcp/`):** Reuses `array-cell.ts`, `pointer.ts`, and `design-tokens.ts` alongside `DsaComponentPalette.tsx` and `LearningSessionCard.tsx`.

---

## Development & Testing

```bash
yarn build:mcp                                  # Build dist/mcp-stdio.mjs
yarn test:typecheck                             # TypeScript typecheck across monorepo
yarn vitest run tests/mcp tests/shell tests/whiteboard  # Run MCP, shell & whiteboard tests
yarn build                                      # Build app + MCP STDIO bundle
```

> Legacy classroom/library routes remain isolated under `/classroom`, `/teacher`, and `/student` while the primary `/` experience focuses on the MCP-first DSA Notebook whiteboard.
