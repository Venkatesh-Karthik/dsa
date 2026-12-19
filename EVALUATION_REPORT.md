# DSA Notebook — Implementation Evaluation Report

**Evaluated Against:** [idea.md](file:///home/thekinggst/projects/DSA%20Notebook/idea.md)  
**Repository Root:** `/home/thekinggst/projects/DSA Notebook`  
**Evaluation Basis:** Direct inspection of source files, configuration, architecture documentation, and repository layout.

---

## 1. Executive Summary & Overall Alignment Assessment

### Overall Alignment: **32%**

The current repository is **not** an MCP-first, live, stateful DSA whiteboard. Instead, it is an expansive, ~163,000+ LOC multi-domain EdTech/LMS platform branded across **Smart Zero**, **Cognora**, and **Codenora** (`smart-zero-monorepo` in [package.json](file:///home/thekinggst/projects/DSA%20Notebook/package.json), `codenora-app` in [codenora-app/package.json](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/package.json)).

While the repository contains a strong Excalidraw whiteboard core, a thoughtful semantic-state-vs-rendering separation, and deterministic DSA executors/primitives, its **foundational product architecture contradicts `idea.md` in three decisive ways**:

1. **Zero MCP Integration:** There is no MCP server, no `@modelcontextprotocol/sdk` dependency, and **zero** MCP references anywhere in `codenora-app/`, `server/`, `packages/`, or `README.md`. Instead, the app relies on direct API-key LLM providers (`NVIDIA_API_KEY`, Ollama, Featherless) — the exact model `idea.md` explicitly deprioritizes.
2. **Pre-Compiled Lesson Player Instead of Live Stateful Canvas:** The primary AI flow compiles a user prompt into an immutable sequence of steps (`CompiledTimeline`) and renders it inside a `LessonPlaybackController` with Play/Pause/Scrub/Replay controls — effectively the *"prerecorded animation player"* that `idea.md` explicitly rejects.
3. **Severe Scope Creep & Product Dilution:** Core DSA Notebook functionality is buried beneath a marketing homepage featuring a Photosynthesis demo, a full Teacher/Student Classroom LMS with auth/rubrics/grading/SQLite persistence, 7 non-DSA subject domains (physics, chemistry/biology, ML, networking, databases, OS), a 3D WebGL voice orb, and a Python TTS microservice.

### Dimension-by-Dimension Alignment Scorecard

| Vision Pillar (`idea.md`) | Alignment | Current State Summary |
| :--- | :---: | :--- |
| **1. MCP-First Experience (No User API Key)** | **0%** | No MCP server, protocol, or agent bridge exists. Direct LLM API-key calls (`NVIDIA_API_KEY`, Ollama, Featherless) are wired into Vite middleware ([server-handler.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/backend/server-handler.ts)). |
| **2. Interactive Infinite Whiteboard** | **85%** | Full Excalidraw fork (`packages/excalidraw`, `packages/element`) with infinite canvas, drawing, text, shapes, arrows, zoom/pan, and multi-page local notebooks ([notebookStore.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/platform/storage/notebookStore.ts)). |
| **3. Stateful DSA Components & Relationships** | **45%** | Strong semantic model ([semantic-world.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/semantic-world.ts)) and deterministic DSA executors ([dsa-executors.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/executors/dsa-executors.ts)), but pointers are raw coordinate arrows ([pointer.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/visual-primitives/pointer.ts)), strings/variables/loops/conditions are missing as first-class components, and `VisualElementRegistry` omits DSA structures. |
| **4. Live Agent-Driven DSA Tools** | **25%** | Local slash commands exist ([command-registry.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/commands/command-registry.ts)), but external agents cannot invoke tools; main AI flow is a pre-compiled `LessonPlaybackController` ([lesson-playback-controller.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/lesson-playback-controller.ts)). |
| **5. Shared, Context-Aware Canvas (Human + Agent)** | **35%** | Good two-way manual edit tracking (`ManualCanvasOverrides` in [canvas-semantic-sync.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/canvas-semantic-sync.ts)) and selection context extraction ([selection-context.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/selection-context.ts)), but no MCP resources/tools allow an external agent to inspect or continue editing the live board. |
| **6. Code & Explanations Coexisting on Canvas** | **30%** | Step-synced multi-language code generation ([code-artifact-service.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/code-generation/code-artifact-service.ts)) works well, but code and explanations live in a right-hand sidebar (`SmartZeroContextualPanel`) rather than as native objects on the whiteboard alongside DSA structures. |
| **7. Product Focus & Scope Discipline** | **10%** | Overbuilt into a 163k+ LOC multi-domain EdTech/LMS suite with classrooms, grading, auth, non-DSA science/math diagrams, and voice synthesis. |
| **Weighted Overall Alignment** | **32%** | Solid canvas and semantic infrastructure, but missing the core MCP mechanism and live-agent interaction paradigm. |

---

## 2. Summary of Original Vision (`idea.md`)

From [idea.md](file:///home/thekinggst/projects/DSA%20Notebook/idea.md), the core product vision rests on seven unambiguous requirements:

1. **Live Stateful Whiteboard, Not an Animation Player:** An Excalidraw-style whiteboard where DSA objects exist as live stateful entities that an agent builds, inspects, and mutates step by step — *not* a prerecorded animation timeline.
2. **MCP-First Architecture (Zero API Keys Required):** DSA Notebook exposes an **MCP server** with meaningful DSA components and tools so any MCP-compatible agent the user already uses (Claude, Gemini, etc.) can connect directly without the user supplying model API keys.
3. **Meaningful Stateful DSA Components:** Linear structures (arrays, strings, linked lists, stacks, queues), non-linear structures (trees, BSTs, heaps, graphs), and algorithm concepts (variables, pointers, indexes, nodes, references, loops, conditions, functions) with real underlying state and relationships (e.g., a pointer bound to an array index, tree nodes linked via parent-child references).
4. **Semantic DSA Operations Over MCP:** Tools operate on DSA objects (create structures, update values, move pointers, change variables, connect nodes, traverse, compare, highlight, step) rather than low-level pixel/shape drawing commands.
5. **Natural Infinite Whiteboard Experience:** DSA components coexist naturally on an infinite canvas with freehand drawing, text, notes, shapes, arrows, grouping, zoom, and pan.
6. **Shared, Context-Aware Canvas:** Both human and AI agent work on the same underlying state. The human can annotate, rearrange, or modify structures and ask questions about the current board state; the agent can read that state and continue from where things stand.
7. **On-Canvas Code & Explanations:** Code examples, explanations, and DSA structures sit together on the same canvas, synchronized to the same algorithmic state.

---

## 3. Features Correctly Implemented (Reusable Assets)

Despite the architectural drift, substantial engineering work in this repository directly supports the `idea.md` vision and should be **preserved and refactored** rather than discarded:

1. **Excalidraw Infinite Whiteboard Core (`85%` aligned)**
   - Built on local monorepo workspace packages (`packages/excalidraw`, `packages/element`, `packages/common`, `packages/math`, `packages/utils`) wrapped in [SharedWhiteboardCanvas.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/components/whiteboard/SharedWhiteboardCanvas.tsx).
   - Provides full Excalidraw capabilities: freehand drawing, text, shapes, arrows, grouping, alignment, zoom/pan, and PNG/SVG/`.excalidraw` export.

2. **Multi-Page Notebook Persistence**
   - [notebookStore.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/platform/storage/notebookStore.ts), [WhiteboardPagesBar.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/components/whiteboard/WhiteboardPagesBar.tsx), and [NotebookWorkspaceBar.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/components/whiteboard/NotebookWorkspaceBar.tsx) provide local multi-notebook and multi-page management, which fits the *"Notebook"* concept well.

3. **Strict Separation of Semantic State from Canvas Rendering**
   - [semantic-world.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/semantic-world.ts) defines domain-level `Entity`, `Relationship`, and `SemanticState` models decoupled from pixels.
   - `layout-engine.ts`, `scene-reconciler.ts`, and `connector-renderer.ts` translate semantic state into collision-free Excalidraw elements with stable identity (`dslId` / `semanticId` in `customData`). This directly supports `idea.md`'s principle that *"the MCP interface is centered on meaningful DSA objects and operations, rather than low-level instructions for drawing arbitrary shapes."*

4. **Two-Way Canvas-to-Semantic Sync & Selection Context**
   - [canvas-semantic-sync.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/canvas-semantic-sync.ts) (`syncCanvasChangesToSemanticModel`, `ManualCanvasOverrides`) tracks manual drags, resizes, text edits, deletions, style changes, and user-added annotations/elements without losing semantic identity.
   - [selection-context.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/selection-context.ts) (`extractSelectedElementsContext`) extracts structured semantic context from currently selected Excalidraw elements—an ideal foundation for an MCP `get_canvas_state` / `get_selection` tool.

5. **Deterministic DSA Executors & Invariant Verifiers**
   - [dsa-executors.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/executors/dsa-executors.ts) implements deterministic state machines for Arrays, Singly/Doubly Linked Lists, Stacks, Queues, Linear/Binary Search, Bubble/Selection/Insertion/Merge/Quick Sort, BST, AVL Tree, Heap, Tree Traversals, BFS, DFS, Dijkstra, and Bellman-Ford.
   - `algorithm-invariants.ts` verifies structural invariants (e.g., BST ordering, AVL balance factors).

6. **DSA Visual Grammars & Primitives**
   - `codenora-app/ai/visual-grammar/` contains dedicated visual grammar modules for `array.ts`, `linked-list.ts`, `stack.ts`, `queue.ts`, `tree.ts`, `graph.ts`, and `matrix.ts`.
   - `codenora-app/ai/visual-primitives/` contains `array-cell.ts`, `linked-list-node.ts`, `tree-node.ts`, `graph-node.ts`, `pointer.ts`, `call-frame.ts`, `edge-weight.ts`, and `annotation.ts`.

7. **Deterministic Slash Command Runner**
   - [command-registry.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/commands/command-registry.ts) and [semantic-command-runner.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/commands/semantic-command-runner.ts) already implement deterministic local operations (`/array`, `/linked-list`, `/stack`, `/queue`, `/binary-tree`, `/avl`, `/heap`, `/graph`, `/matrix`, `/insert`, `/delete`, `/push`, `/pop`, `/peek`, `/enqueue`, `/dequeue`, `/connect`, `/disconnect`, `/edge`, `/rotate`, `/reverse`). These are conceptually very close to the tool primitives an MCP server needs.

---

## 4. Features Missing or Incorrectly Implemented

### 4.1 Missing: MCP Server & Agent Connection Layer (Critical Gap)
- **What `idea.md` requires:** An MCP server exposing DSA components and tools so external agents (Claude, Gemini, etc.) can connect without API keys.
- **What exists:** Zero MCP implementation. Searching the codebase (`codenora-app/`, `server/`, `packages/`, `package.json`, `README.md`) yields **no matches** for `mcp` or `@modelcontextprotocol/sdk`.
- **Impact:** The central differentiator of `idea.md` does not exist yet.

### 4.2 Incorrect Paradigm: Direct API-Key LLM Backend Instead of MCP
- **What `idea.md` requires:** *"People should not need to provide their own model API key... A direct API-based integration may be considered later. It is not the primary direction of the initial product."*
- **What exists:** [server-handler.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/backend/server-handler.ts) and [vite-plugin.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/backend/vite-plugin.ts) hardwire `POST /api/ai/teach` to direct LLM providers (`NVIDIA_API_KEY` / Nemotron, Ollama, Featherless) plus mock lessons. The product built the *deferred future direction* instead of the *primary MCP direction*.

### 4.3 Incorrect Paradigm: Pre-Compiled Animation Player Instead of Live Stateful Interaction
- **What `idea.md` requires:** *"Instead of showing a predefined animation, DSA Notebook lets an AI agent build a visualization on the canvas, operate on it, and continue interacting with it as the algorithm progresses."*
- **What exists:** [AITeachingAgent.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/components/AITeachingAgent.tsx), [lesson-playback-controller.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/lesson-playback-controller.ts), and [SmartZeroTimeline.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/components/SmartZeroTimeline.tsx) treat AI output as an immutable `CompiledTimeline` played back with `Play / Pause / Prev / Next / Seek / Replay / Speed` controls. Even [README.md](file:///home/thekinggst/projects/DSA%20Notebook/README.md#L26) describes an *"immutable step-by-step state timeline"*.
- **Why this clashes:** A connected MCP agent cannot naturally build a structure incrementally, pause for student questions, modify an array value based on a student's "what-if" request, and continue stepping on the same live state when the entire architecture assumes a pre-compiled closed timeline.

### 4.4 Missing / Incomplete Stateful DSA Components & Relationships
- **Pointers lack semantic binding:** In [pointer.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/visual-primitives/pointer.ts#L9-L18), `createPointer` accepts raw pixel coordinates (`x`, `y`, `targetX`, `targetY`) rather than binding to `(targetStructureId, indexOrNodeId)`. Moving an array or inserting an element does not automatically keep a semantic `low`/`mid`/`high`/`i` pointer attached as a first-class stateful relationship.
- **Missing DSA primitives:** `idea.md` explicitly names **strings**, **variables** (e.g., `largest = 10`), **loops**, **conditions**, and **functions** alongside linear/non-linear structures.
  - Strings do not have a dedicated executor or visual grammar in `codenora-app/ai/visual-grammar/` (only `array`, `linked-list`, `stack`, `queue`, `tree`, `graph`, `matrix`, `generic-concept`).
  - Standalone live variable watch blocks, loop counters, and condition evaluation badges are not exposed as interactive stateful components.
- **DSA structures omitted from manual `VisualElementRegistry`:** [element-registry.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/visual-elements/element-registry.ts#L620-L641) lists 15 categories (`basic_shapes`, `flowchart`, `tables`, `containers`, `swimlanes`, `connectors`, `timeline`, `mathematics`, `charts`, `science`, `mind_maps`, `hierarchies`, `relationships`, `comparison_decision`, `cycles`) — **none of which are DSA structures** like Array, Linked List, Stack, Queue, BST, Heap, or Pointer. A human user cannot manually drop stateful DSA components from the element library onto the whiteboard.

### 4.5 Missing Granular Agent Operations
- [idea.md](file:///home/thekinggst/projects/DSA%20Notebook/idea.md#L39-L43) explicitly specifies operations for: creating structures/elements, updating values, **moving pointers**, **changing variables**, connecting nodes, traversing structures, **comparing values**, **highlighting elements**, and **representing algorithm steps**.
- While [command-registry.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/commands/command-registry.ts) covers structure creation and basic mutations (`/insert`, `/push`, `/connect`, `/rotate`), there are **no standalone tools/commands** to create/move named pointers (`i`, `low`, `mid`, `high`), create/update tracked variables (`largest = 25`), visually represent a comparison between two elements, or inspect the current canvas state.

### 4.6 Code & Explanations Are Siloed Off-Canvas
- **What `idea.md` requires:** *"Code, written explanations, and DSA visualizations can coexist on the same canvas. A code example can sit beside the data structure it operates on."*
- **What exists:** [code-artifact-service.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/code-generation/code-artifact-service.ts) and [SmartZeroContextualPanel.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/components/SmartZeroContextualPanel.tsx) render `Analyze`, `Explain`, `Code`, and `Practice` inside a **docked right-hand side panel**, separate from the Excalidraw canvas. Code blocks cannot be placed as native whiteboard objects next to an array or tree, nor can they be exported with the `.excalidraw` scene or annotated directly with Excalidraw arrows.

---

## 5. Unnecessary Features & Deviations from `idea.md`

Roughly **65–75% of the codebase** implements features outside `idea.md`. File and LOC counts illustrate the scale of divergence:
- `codenora-app/ai`: **194 files / 100,709 LOC**
- `codenora-app/src`: **110 files / 37,965 LOC**
- `codenora-app/components`: **47 files / 19,730 LOC**
- `server`: **19 files / 4,559 LOC**

Key deviations and unnecessary additions:

1. **Full Classroom LMS & Auth Platform (`codenora-app/src/teacher/`, `codenora-app/src/student/`, `server/`)**
   - Teacher Studio, Lesson Builder, Rubric Editor, Live Session Control HUD (freeze session, viewport broadcast, room codes), Student Monitoring Grid, Submission Grading Review, Student Join flow, and SQLite-backed REST/WebSocket routes ([authRoutes.ts](file:///home/thekinggst/projects/DSA%20Notebook/server/api/routes/authRoutes.ts), `lessonRoutes.ts`, `sessionRoutes.ts`, `submissionRoutes.ts`).
   - None of this appears in `idea.md`, which focuses on an individual learner/developer and their MCP-connected AI agent sharing a whiteboard.

2. **Elaborate Marketing Homepage & Photosynthesis Demo (`codenora-app/src/shell/HomePage.tsx`, `src/shell/homepage/`)**
   - [HomePage.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/shell/HomePage.tsx) opens to a 6-section storytelling landing page featuring ReactBits shader/kinetic typography components (`DitherVeil`, `MicroSlats`, `ParticleText`, `ShapeGrid`, `Topography`, `WarpText`) and an interactive **Photosynthesis** demo ([photosynthesisDemo.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/shell/homepage/data/photosynthesisDemo.ts)). This actively obscures the DSA Notebook product identity.

3. **Non-DSA Academic Domains & Diagramming (`domain-knowledge/`, `visual-primitives/`)**
   - Domain modules for `databases.ts`, `machine-learning.ts`, `networking.ts`, `operating-systems.ts`, `physics.ts`, plus `science-visualization.ts`, `math-visualization.ts`, `chart-primitive.ts`, and `timeline-primitive.ts`. `idea.md` specifically scopes the product to **Data Structures and Algorithms (DSA)**.

4. **Local Neural TTS Microservice & 3D WebGL Voice Orb (`smart-zero-voice/`, `ai/voice/`, `SmartZeroOrb/`)**
   - A Python Chatterbox-Turbo TTS server (`smart-zero-voice/server.py`), 14 TypeScript voice orchestration files (`codenora-app/ai/voice/`), and a 9-file WebGL/physics floating orb (`codenora-app/components/SmartZeroOrb/`). Voice narration is not part of `idea.md` and consumes significant UI and architectural complexity.

5. **Speculative / Over-Engineered AI Cognitive Subsystems (`codenora-app/ai/`)**
   - Modules like `teacher-brain.ts`, `teacher-brain-orchestrator.ts`, `conceptual-journey-optimizer.ts`, `counterfactual-engine.ts`, `learner-model.ts`, `student-state.ts`, `confidence-model.ts`, `adaptation-engine.ts`, and `progressive/` (7 files) add massive indirection for an autonomous AI tutor model rather than a clean tool-driven MCP workspace.

6. **Severe Branding Fragmentation**
   - The repo is simultaneously named `DSA Notebook` (folder & `idea.md`), `Smart Zero` (`README.md`, `package.json` `smart-zero-monorepo`, `SmartZeroHeader`), `Cognora` (`codenora-app/ai/*`, `docs/SMART_ZERO_SYSTEM_ARCHITECTURE.md`), and `Codenora` (`codenora-app/`).

---

## 6. UI/UX & Technical Architecture Evaluation

### 6.1 UI/UX Evaluation
- **Wrong Default Entry Experience:** Opening the app lands on `mode = "home"` in [AppShell.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/shell/AppShell.tsx#L133), presenting a marketing showcase and Teacher/Student/Auth portals instead of immediately opening the Excalidraw DSA Notebook canvas.
- **UI Chrome Overload vs. "Real Whiteboard" Feel:** [AITeachingAgent.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/components/AITeachingAgent.tsx#L4-L15) surrounds the canvas with a top header, left drawing toolbar, bottom timeline scrubber, AI prompt composer dock, right-hand 4-tab inspector panel, legend, zoom controls, voice orb, and modals. Rather than *"feeling like someone is explaining an algorithm on a real whiteboard"*, it feels like a heavy video/lesson player inside a SaaS portal.
- **No MCP Onboarding or Connection Visibility:** A user who reads `idea.md` and launches the app has no way to see an MCP server URL/command, copy a Claude Desktop / Gemini CLI / Cursor MCP config snippet, or see whether an external agent is currently connected and editing the board.

### 6.2 Technical & Code Quality Evaluation
- **Monolithic God Component:** [AITeachingAgent.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/components/AITeachingAgent.tsx) is **4,751 lines** in a single file, mixing canvas management, command execution, AI lesson compilation, playback state, voice synthesis, handwriting detection, contextual inspection, and layout.
- **Excessive Subsystem Sprawl:** `codenora-app/ai/` spans **194 files and 100,709 LOC** with overlapping layers (`authoritative-model.ts`, `semantic-world.ts`, `smart-zero-world-model.ts`, `concept-model.ts`, `problem-model.ts`, `scene-state.ts`, `scene-graph.ts`). Maintaining or extending DSA components across this many abstraction layers creates unnecessary friction.
- **Duplicate & Diverged Whiteboard Modules:** Two parallel whiteboard directories exist and have drifted out of sync:
  - `codenora-app/components/whiteboard/` (`SessionWsClient.ts`, `SharedWhiteboardCanvas.tsx`, `canvasModeConfig.ts`, `educationalLayers.ts`, `index.ts`, `types.ts`)
  - `codenora-app/src/components/whiteboard/` (same 6 files — all differing from the first set — plus `NotebookWorkspaceBar.tsx` and `WhiteboardPagesBar.tsx`)
- **Dead Legacy Entry Point:** [codenora-app/App.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/App.tsx) is no longer mounted by [codenora-app/index.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/index.tsx) (which mounts `AppShell`) and is only imported by `codenora-app/tests/collab.test.tsx`.
- **Production Packaging Flaw:** [vite-plugin.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/backend/vite-plugin.ts) mounts the REST API (`/api/*`), AI endpoints (`/api/ai/*`), SQLite migrations, and WebSocket hub (`/ws` via [sessionHub.ts](file:///home/thekinggst/projects/DSA%20Notebook/server/ws/sessionHub.ts)) inside Vite's `configureServer` and `configurePreviewServer`. However, `yarn start:production` in [codenora-app/package.json](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/package.json#L49-L50) runs `http-server build`, which serves static files only—meaning there is **no standalone production backend entry point** for WebSockets or APIs.

---

## 7. Prioritized Action Plan

### Critical (Must Do First — Establish the Core `idea.md` Product)

1. **Build the DSA Notebook MCP Server & Live Canvas Bridge**
   - Create a dedicated package (e.g., `packages/mcp-server` or `mcp-server/`) using the official `@modelcontextprotocol/sdk` supporting **stdio** (for local Claude Desktop / Gemini CLI / Cursor) and **Streamable HTTP**.
   - Connect the MCP server to the open browser whiteboard via a lightweight standalone WebSocket/HTTP bridge so MCP tool calls mutate the live canvas in real time and MCP reads reflect the user's latest canvas edits.
2. **Define a Clean, Canonical Stateful DSA Scene Store**
   - Consolidate DSA state into a single live mutable store (wrapping the best parts of `semantic-world.ts` and `dsa-executors.ts`) where entities have real semantic relationships:
     - Structures: `array`, `string`, `linked_list`, `stack`, `queue`, `tree`, `bst`, `heap`, `graph`
     - Algorithm objects: `variable` (`name`, `value`), `pointer` (`name`, bound to `{ targetId, index | nodeId }`), `highlight` / `comparison` state, `code_block`, and `note`
   - When a structure updates (e.g., array insert/shift or tree rotation), bound pointers and edges automatically recompute their Excalidraw geometry via `layout-engine.ts` + `scene-reconciler.ts`.
3. **Expose the Core Semantic DSA MCP Tool & Resource Surface**
   - **Read / Context tools & resources:** `get_canvas_state` (returns active DSA structures, variables, pointers, code blocks, user annotations, and currently selected elements), `list_structures`.
   - **Structure tools:** `create_array`, `create_string`, `create_linked_list`, `create_stack`, `create_queue`, `create_tree`, `create_graph`, `update_values`, `insert_element`, `remove_element`, `connect_nodes`, `disconnect_nodes`, `swap_elements`.
   - **Algorithm execution tools:** `create_pointer`, `move_pointer`, `remove_pointer`, `set_variable`, `compare_elements`, `highlight_elements`, `clear_highlights`, `step_annotation` (or `add_explanation`).
   - **Canvas coexistence tools:** `add_code_block`, `highlight_code_line`, `add_note`, `focus_region`.
4. **Make the Whiteboard + MCP Connection the Default Entry Screen**
   - Update [AppShell.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/src/shell/AppShell.tsx) to launch directly into the DSA Notebook whiteboard by default (instead of the marketing `HomePage` / LMS portal).
   - Add a clean, unobtrusive **MCP Status & Setup** badge in the whiteboard header showing connection state (`Connected to Agent` / `Waiting for MCP client`) and a one-click modal to copy the `mcpServers` JSON snippet.

### High (Align Execution Model, UI, and Deployment)

5. **Replace the Pre-Compiled Timeline Assumption with Live Mutable Canvas State**
   - Decouple canvas rendering in [AITeachingAgent.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/components/AITeachingAgent.tsx) from `LessonPlaybackController` (`CompiledTimeline`). Let MCP tool calls (and local slash commands) apply incremental, live mutations directly to the active board state, preserving user drawings/notes via [canvas-semantic-sync.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/canvas-semantic-sync.ts).
   - Break up the 4,751-line `AITeachingAgent.tsx` into focused modules (canvas sync bridge, MCP command dispatcher, whiteboard overlay controls).
6. **Put Code & Explanations Directly on the Canvas**
   - Refactor code rendering from [CodeArtifactService](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/code-generation/code-artifact-service.ts) / `SmartZeroContextualPanel` into native Excalidraw canvas objects (monospace code block group with active-line highlight marker + linked explanation callout) placed alongside the data structure they describe.
7. **Expose Stateful DSA Components in the Manual Whiteboard Palette**
   - Register `array`, `string`, `linked_list`, `stack`, `queue`, `binary_tree`, `graph`, `pointer`, `variable`, and `code_block` in [VisualElementRegistry](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/visual-elements/element-registry.ts) and the toolbar so humans can insert and edit the exact same stateful DSA objects manually—enabling human-led demonstrations and mixed human/AI editing.
8. **Create a Standalone Production Server**
   - Extract the WebSocket bridge and API mounting out of [vite-plugin.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/backend/vite-plugin.ts) into a standalone Node entrypoint (`server/main.ts` or similar) so both dev and production builds (`yarn start:production`) support the live MCP-to-canvas WebSocket bridge.

### Medium (De-Bloating, Cleanup, and Brand Alignment)

9. **Isolate or Remove Non-Vision Subsystems**
   - Remove or archive out-of-scope modules from the default app bundle and navigation:
     - Classroom LMS (`codenora-app/src/teacher/*`, `codenora-app/src/student/*`, `server/api/routes/{auth,lesson,session,submission}Routes.ts`)
     - Photosynthesis marketing homepage (`codenora-app/src/shell/HomePage.tsx`, `src/shell/homepage/*`)
     - Non-DSA domain packs (`databases.ts`, `machine-learning.ts`, `networking.ts`, `operating-systems.ts`, `physics.ts`, `science-visualization.ts`)
     - Voice TTS (`smart-zero-voice/`, `codenora-app/ai/voice/`, `SmartZeroOrb/`)
     - Speculative cognitive modeling (`teacher-brain*.ts`, `learner-model.ts`, `student-state.ts`, `confidence-model.ts`, `counterfactual-engine.ts`)
10. **Eliminate Duplicate & Dead Code**
    - Consolidate `codenora-app/components/whiteboard/` and `codenora-app/src/components/whiteboard/` into a single canonical location.
    - Remove dead [codenora-app/App.tsx](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/App.tsx) (or update `collab.test.tsx`).
11. **Unify Product Branding to "DSA Notebook"**
    - Standardize naming across `package.json`, `README.md`, HTML `<title>`, and UI chrome, replacing `Smart Zero` / `Cognora` / `Codenora` references.

### Low (Future Enhancements After Core MCP Experience Works)

12. **Add Control-Flow & Call-Stack Components**
    - Add stateful `loop`, `condition`, and `call_frame` (building on [call-frame.ts](file:///home/thekinggst/projects/DSA%20Notebook/codenora-app/ai/visual-primitives/call-frame.ts)) components for recursion and nested-loop visualizations.
13. **Add Lightweight State Checkpoints (Snapshot History)**
    - Instead of a rigid animation timeline, provide lightweight undo/checkpoint snapshots on the live whiteboard so a user or agent can rewind to an earlier algorithm state or branch an exploration.
14. **Optional Direct-API Adapter (Strictly Secondary)**
    - Only after the MCP-first experience is complete and validated, optionally keep a stripped-down direct-API adapter behind an opt-in setting for users without an external MCP client.
