# DSA Notebook — MCP Setup & Architecture Guide

**DSA Notebook** is an MCP-first interactive Excalidraw whiteboard where external AI agents (Claude Desktop, Claude Code, Gemini CLI, Cursor, or any MCP-compatible client) create, inspect, and manipulate live, stateful Data Structures and Algorithms directly on the canvas—**with zero LLM API keys required inside DSA Notebook**.

---

## 1. Architecture Overview

```mermaid
flowchart LR
    Agent["External MCP Client\n(Claude / Gemini / Cursor)"]
    Agent -->|"Streamable HTTP (/mcp)"| HttpTx["server/mcp/httpTransport.ts"]
    Agent -->|"STDIO (dist/mcp-stdio.mjs)"| StdioProxy["server/mcp/stdioEntry.ts"]
    StdioProxy -->|"POST /api/mcp-bridge/execute"| Hub
    HttpTx --> McpSrv["server/mcp/dsaMcpServer.ts"]
    McpSrv --> Hub["server/mcp/dsaBridgeHub.ts"]
    Hub --> Engine["server/dsa/dsaStateModel.ts\n(Canonical Coordinate-Free State)"]
    Hub <-->|"WebSocket (/ws/mcp)"| Hook["codenora-app/src/dsa-mcp/useDsaMcpBridge.ts"]
    Hook --> Renderer["dsaCanvasRenderer.ts\n(array-cell, pointer, design-tokens)"]
    Renderer --> Excalidraw["Excalidraw Canvas\n(SharedWhiteboardCanvas.tsx)"]
```

### Key Architectural Guarantees
- **Coordinate-Free Source of Truth:** `DsaStateEngine` (`server/dsa/dsaStateModel.ts`) stores arrays, elements, semantic pointers (`targetStructureId`, `targetElementId`, `targetIndex`, `bindingMode`), variables, highlights, comparisons, user annotations, and selections without raw pixel coordinates.
- **Semantic Pointer Binding:**
  - `bindingMode: "element"` (default): When elements are inserted or removed, pointers follow their bound `elementId` and update `targetIndex` automatically (or detach cleanly to `null` if the bound element is removed).
  - `bindingMode: "index"`: Pointers stay pinned to their numeric `targetIndex` across insertions/removals (detaching if the index falls out of bounds).
- **Non-Destructive Canvas Sync:** `reconcileDsaCanvas` preserves all user-drawn Excalidraw elements (handwritten notes, shapes, arrows, freedraw) untouched. Dragging an array on canvas shifts its `layoutOverrides` so bound pointers immediately snap along with it, and editing a cell value or adding notes/selections syncs back to the canonical state for the MCP agent to inspect.

---

## 2. Quick Start

### 1. Install Dependencies & Build STDIO MCP Bundle
```bash
yarn install
yarn build:mcp
```

### 2. Start DSA Notebook
```bash
yarn start
```
Open `http://localhost:3001` (or the port printed by Vite—`.env.development` defaults `VITE_APP_PORT=3001`, while standalone server defaults to `3000`). DSA Notebook launches directly into the Excalidraw whiteboard with an **MCP Ready** status pill in the top-right header.

Click **MCP Ready** in the header at any time to view your active session ID, live structure counts, and copy-paste JSON snippets.

---

## 3. Connecting External MCP Clients

DSA Notebook supports **both** standard MCP transports simultaneously:

### Option A: Streamable HTTP (`/mcp`)
Point any HTTP-capable MCP client to:
```text
http://localhost:3001/mcp
```

Example `mcpServers` config:
```json
{
  "mcpServers": {
    "dsa-notebook": {
      "type": "http",
      "url": "http://localhost:3001/mcp"
    }
  }
}
```

### Option B: STDIO (`dist/mcp-stdio.mjs`) — Claude Desktop, Claude Code, Gemini CLI, Cursor
Run `yarn build:mcp` once to generate `dist/mcp-stdio.mjs`, then configure your client to launch it. Keep `yarn start` running in the background so STDIO tool calls forward immediately to the live browser whiteboard via `/api/mcp-bridge/execute`.

#### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "dsa-notebook": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/DSA Notebook/dist/mcp-stdio.mjs"],
      "env": {
        "DSA_NOTEBOOK_URL": "http://localhost:3001"
      }
    }
  }
}
```

#### Claude Code
```bash
claude mcp add dsa-notebook -- node "/ABSOLUTE/PATH/TO/DSA Notebook/dist/mcp-stdio.mjs"
```

#### Gemini CLI (`~/.gemini/settings.json`)
```json
{
  "mcpServers": {
    "dsa-notebook": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/DSA Notebook/dist/mcp-stdio.mjs"],
      "env": {
        "DSA_NOTEBOOK_URL": "http://localhost:3001"
      }
    }
  }
}
```

> **Note for Custom Ports:** When `DSA_NOTEBOOK_URL` is omitted, the STDIO bridge automatically probes `http://localhost:3001` then `http://localhost:3000`. Set `DSA_NOTEBOOK_URL` explicitly if you run on another port.

---

## 4. Exposed MCP Tools & Resources

### Tools (25)
| Category | Tool | Purpose |
| :--- | :--- | :--- |
| **Arrays** | `create_array` | Create a stateful indexed array (`id?`, `label?`, `values`, `overwrite?`). |
| | `get_array` | Inspect an array's elements, attached pointers, and active highlights. |
| | `update_array_element` | Update a cell's value at `index` while preserving identity & pointers. |
| | `insert_element` | Insert a value at `index`, shifting/updating bound pointers cleanly. |
| | `remove_element` | Remove an element at `index`, shifting or detaching bound pointers. |
| | `swap_elements` | Swap values between `indexA` and `indexB`. |
| **Pointers** | `create_pointer` | Bind a named pointer (`i`, `low`, `mid`, `high`) with `bindingMode: "element" \| "index"`. |
| | `move_pointer` | Move a pointer (by ID or name) to a new index or array. |
| | `remove_pointer` | Remove a pointer from the whiteboard. |
| **Variables** | `create_variable` | Create a tracked variable card (`name`, `value`, `label?`, `highlight?`). |
| | `set_variable` | Update a variable's value (or create with `createIfMissing: true`). |
| **Compare & Highlight** | `compare_elements` | Compare two operands (`array_element` or `variable`), draw comparison link/badge, return boolean result. |
| | `highlight_elements` | Highlight array indices with semantic style (`current`, `target`, `found`, `visited`, `compare`, `warning`, `eliminated`, `accent`). |
| | `clear_highlights` | Clear highlights and/or comparisons. |
| **Learning Sessions** | `create_learning_session` | Start a step-by-step teaching session (with optional Step 1 snapshot & explanation). |
| | `add_learning_step` | Capture current DSA canvas state and teaching explanation as a navigable step with diffs. |
| | `get_learning_session` | Inspect full lesson steps, current step index, diffs, and user-modification state. |
| | `go_to_learning_step` | Jump to a zero-based step index, synchronizing the canvas while keeping freehand notes. |
| | `next_learning_step` | Advance to the next step and update the canvas checkpoint. |
| | `previous_learning_step` | Return to the previous step and restore its canvas checkpoint. |
| | `update_learning_explanation` | Refine the teaching text or title on the current or specified step. |
| | `get_learning_progress` | Inspect progress (`stepNumber`, `totalSteps`, `percentComplete`, `mode`, `currentStepModifiedByUser`). |
| **Inspection & Sessions** | `get_canvas_state` | Read full canonical DSA state, learning session summary, user annotations, and selection. |
| | `list_structures` | List concise summaries of arrays, pointers, and variables. |
| | `list_sessions` | List connected browser whiteboard sessions and active notebooks/pages. |

### Resources (3)
- `dsa://canvas/state` — JSON snapshot of the active whiteboard state (including user annotations and selection).
- `dsa://sessions` — JSON list of connected browser sessions.
- `dsa://learning/session` — JSON state of the active learning session, steps, and progress.

---

## 5. Reused Infrastructure vs. New Modules

- **Reused directly:**
  - `packages/excalidraw`, `packages/element`, `packages/math`, `packages/common`, `packages/utils` (Excalidraw canvas & element factories)
  - `codenora-app/src/components/whiteboard/SharedWhiteboardCanvas.tsx`
  - `codenora-app/src/platform/storage/notebookStore.ts`, `WhiteboardPagesBar.tsx`, `NotebookWorkspaceBar.tsx`
  - `codenora-app/ai/visual-primitives/array-cell.ts`, `pointer.ts`, `design-tokens.ts`
  - `codenora-app/ai/semantic-world.ts` (`projectToSemanticState()`)
  - `server/index.ts` & `codenora-app/ai/backend/vite-plugin.ts`
- **Legacy modules isolated (not on default `/` path):**
  - Classroom Teacher/Student flows remain accessible under `/classroom`, `/teacher`, and `/student` without interfering with the default MCP whiteboard.

---

## 6. Current Scope & What Remains Incomplete

### What Works Now (First Vertical Slice)
- Whiteboard-first launch on `/` with multi-page notebook persistence and Excalidraw drawing/annotations.
- Real MCP server (`@modelcontextprotocol/sdk`) over both **STDIO** (`dist/mcp-stdio.mjs`) and **Streamable HTTP** (`/mcp`).
- Live WebSocket bridge (`/ws/mcp`) synchronizing MCP operations to the active browser canvas in real time.
- Canonical stateful Array, Semantic Pointer (`element` and `index` binding modes), Variable, Highlight, and Comparison engine.
- Bidirectional user sync: manual array drags keep pointers attached; manual cell/variable text edits, user annotations, and selections sync back to `get_canvas_state`.

### Remaining for Subsequent Milestones
- Extending the canonical stateful MCP store & component palette from "Coming soon" into full interactive support for **strings, linked lists, stacks, queues, trees/BSTs, heaps, and graphs** (reusing `codenora-app/ai/visual-grammar/*` and `codenora-app/ai/executors/dsa-executors.ts`).
- First-class **on-canvas Code & Explanation block** MCP tools (replacing side-panel code views).
- Eventual isolation/removal of unused legacy LMS, voice TTS, and non-DSA domain modules once all DSA structures are migrated.
