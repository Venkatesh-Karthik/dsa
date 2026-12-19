import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import WebSocket from "ws";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import { createStandaloneServer } from "../../server/index";
import { DsaBridgeHub, type ServerToBrowserMessage } from "../../server/mcp/dsaBridgeHub";

function waitForWsMessage(
  messages: ServerToBrowserMessage[],
  predicate: (msg: ServerToBrowserMessage) => boolean,
  timeoutMs = 5000,
): Promise<ServerToBrowserMessage> {
  const existing = messages.find(predicate);
  if (existing) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      const hit = messages.find(predicate);
      if (hit) {
        clearInterval(timer);
        resolve(hit);
        return;
      }
      if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for WebSocket message`));
      }
    }, 20);
  });
}

function parseToolJson(res: any): any {
  const text = res?.content?.[0]?.text;
  if (!text) {
    throw new Error(`Expected text tool response, got: ${JSON.stringify(res)}`);
  }
  return JSON.parse(text);
}

describe("DSA Notebook MCP End-to-End (Streamable HTTP + STDIO + Live Browser WS)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn().catch(() => {});
    }
  });

  async function bootServerAndBrowser() {
    const hub = new DsaBridgeHub();
    const standalone = createStandaloneServer({
      port: 0,
      dbPath: ":memory:",
      dsaHub: hub,
    });
    const { port, close } = await standalone.listen(0);
    cleanups.push(close);

    const received: ServerToBrowserMessage[] = [];
    const ws = new WebSocket(
      `ws://127.0.0.1:${port}/ws/mcp?sessionId=browser-e2e&notebookId=nb-e2e&notebookTitle=Algorithms&pageId=page-1`,
    );
    ws.on("message", (raw) => {
      received.push(JSON.parse(raw.toString("utf-8")) as ServerToBrowserMessage);
    });

    await new Promise<void>((resolve, reject) => {
      ws.on("open", () => resolve());
      ws.on("error", reject);
    });
    cleanups.push(async () => {
      ws.close();
    });

    await waitForWsMessage(received, (m) => m.type === "dsa_state_snapshot");
    return { port, ws, received };
  }

  it("supports full 9-step external agent workflow over Streamable HTTP (/mcp) with live bidirectional WS sync", async () => {
    const { port, ws, received } = await bootServerAndBrowser();

    const client = new Client({ name: "e2e-http-agent", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    // 1. Discover MCP tools & resources
    const toolsRes = await client.listTools();
    const toolNames = toolsRes.tools.map((t) => t.name);
    expect(toolNames).toEqual(
      expect.arrayContaining([
        "create_array",
        "get_array",
        "update_array_element",
        "insert_element",
        "remove_element",
        "swap_elements",
        "create_pointer",
        "move_pointer",
        "remove_pointer",
        "create_variable",
        "set_variable",
        "compare_elements",
        "highlight_elements",
        "clear_highlights",
        "get_canvas_state",
        "list_structures",
        "list_sessions",
      ]),
    );

    const resourcesRes = await client.listResources();
    expect(resourcesRes.resources.map((r) => r.uri)).toEqual(
      expect.arrayContaining(["dsa://canvas/state", "dsa://sessions"]),
    );

    // 2. Create an array on the live canvas
    const createArrRes = parseToolJson(
      await client.callTool({
        name: "create_array",
        arguments: { id: "nums", label: "nums", values: [10, 25, 7, 42, 18] },
      }),
    );
    expect(createArrRes.browserConnected).toBe(true);
    expect(createArrRes.array.elements.map((e: any) => e.value)).toEqual([
      10, 25, 7, 42, 18,
    ]);

    await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "create_array",
    );

    // 3. Create & move pointers, plus variable
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "i", arrayId: "nums", index: 0, bindingMode: "element" },
    });
    await client.callTool({
      name: "create_variable",
      arguments: { name: "largest", value: 10 },
    });
    await client.callTool({
      name: "move_pointer",
      arguments: { pointerId: "i", index: 1 },
    });

    // 4. Compare & highlight elements, update variable
    const cmpRes = parseToolJson(
      await client.callTool({
        name: "compare_elements",
        arguments: {
          left: { kind: "array_element", arrayId: "nums", index: 1 },
          right: { kind: "variable", variableName: "largest" },
          operator: ">",
          label: "New max check",
        },
      }),
    );
    expect(cmpRes.comparison.result).toBe(true);

    await client.callTool({
      name: "set_variable",
      arguments: { name: "largest", value: 25 },
    });
    await client.callTool({
      name: "highlight_elements",
      arguments: { arrayId: "nums", indices: [1], style: "found", replace: true },
    });

    // 5. Insert element at index 0 -> element-bound pointer 'i' shifts from 1 -> 2
    const insertRes = parseToolJson(
      await client.callTool({
        name: "insert_element",
        arguments: { arrayId: "nums", index: 0, value: 99 },
      }),
    );
    expect(insertRes.updatedPointers[0].targetIndex).toBe(2);

    const insertWsMsg = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "insert_element",
    );
    if (insertWsMsg.type === "dsa_state_update") {
      expect(insertWsMsg.state.pointers.i.targetIndex).toBe(2);
      expect(insertWsMsg.state.structures.nums.elements[2].value).toBe(25);
    }

    // 6. Browser sends manual user edit + handwritten note + selection
    const el2 = insertRes.array.elements[2];
    ws.send(
      JSON.stringify({
        type: "user_canvas_sync",
        payload: {
          elementValueEdits: [
            {
              arrayId: "nums",
              elementId: el2.elementId,
              index: 2,
              value: "105",
            },
          ],
          userAnnotations: [
            {
              id: "user-note-1",
              type: "text",
              text: "Why did i shift after insert?",
              x: 320,
              y: 40,
              width: 200,
              height: 24,
            },
          ],
          selection: {
            elementIds: ["cell-rect-2"],
            dsaTargets: [
              {
                kind: "array_element",
                structureId: "nums",
                elementId: el2.elementId,
                index: 2,
              },
            ],
          },
        },
      }),
    );

    // Wait briefly for server to process WS message
    await new Promise((r) => setTimeout(r, 80));

    // 7. External agent reads latest state via tool AND MCP resource
    const latestStateRes = parseToolJson(
      await client.callTool({ name: "get_canvas_state", arguments: {} }),
    );
    expect(latestStateRes.state.structures.nums.elements[2].value).toBe(105);
    expect(latestStateRes.state.userAnnotations[0].text).toBe(
      "Why did i shift after insert?",
    );
    expect(latestStateRes.state.selection.dsaTargets[0].index).toBe(2);

    const resourceRead = await client.readResource({ uri: "dsa://canvas/state" });
    const resourceText = (resourceRead.contents[0] as any).text;
    expect(resourceText).toContain("Why did i shift after insert?");

    // 8. Agent continues mutating the visualization using the updated user state
    const nextCmp = parseToolJson(
      await client.callTool({
        name: "compare_elements",
        arguments: {
          left: { kind: "array_element", arrayId: "nums", index: 2 },
          right: { kind: "variable", variableName: "largest" },
          operator: ">",
        },
      }),
    );
    expect(nextCmp.comparison.left.value).toBe(105);
    expect(nextCmp.comparison.result).toBe(true);
  });

  it("bridges real STDIO MCP client (dist/mcp-stdio.mjs) to the live browser WebSocket", async () => {
    const { port, received } = await bootServerAndBrowser();

    const stdioBundle = path.resolve(process.cwd(), "dist/mcp-stdio.mjs");
    const client = new Client({ name: "e2e-stdio-agent", version: "1.0.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [stdioBundle],
      env: {
        ...process.env,
        DSA_NOTEBOOK_URL: `http://127.0.0.1:${port}`,
      } as Record<string, string>,
      stderr: "pipe",
    });

    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    const tools = await client.listTools();
    expect(tools.tools.length).toBeGreaterThanOrEqual(17);

    const res = parseToolJson(
      await client.callTool({
        name: "create_array",
        arguments: { id: "stdio_arr", values: [3, 6, 9] },
      }),
    );
    expect(res.array.id).toBe("stdio_arr");
    expect(res.browserConnected).toBe(true);

    await client.callTool({
      name: "create_pointer",
      arguments: { name: "mid", arrayId: "stdio_arr", index: 1 },
    });

    const wsUpdate = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "create_pointer",
    );
    if (wsUpdate.type === "dsa_state_update") {
      expect(wsUpdate.state.structures.stdio_arr.elements.map((e) => e.value)).toEqual([
        3, 6, 9,
      ]);
      expect(wsUpdate.state.pointers.mid.targetIndex).toBe(1);
    }

    const stateRes = parseToolJson(
      await client.callTool({ name: "get_canvas_state", arguments: {} }),
    );
    expect(stateRes.state.structures.stdio_arr.elements).toHaveLength(3);
  }, 15000);

  it("synchronizes MCP learning sessions, browser Prev/Next navigation, student edits, and reset over Streamable HTTP + WS", async () => {
    const { port, ws, received } = await bootServerAndBrowser();

    const client = new Client({ name: "e2e-teacher-agent", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${port}/mcp`),
    );
    await client.connect(transport);
    cleanups.push(async () => {
      await transport.close();
    });

    // Discover 25 tools (17 DSA/session + 8 learning session) and 3 resources
    const toolsRes = await client.listTools();
    const toolNames = toolsRes.tools.map((t) => t.name);
    expect(toolNames).toContain("create_learning_session");
    expect(toolNames).toContain("add_learning_step");
    expect(toolNames).toContain("previous_learning_step");
    expect(toolNames).toContain("next_learning_step");
    expect(toolsRes.tools.length).toBeGreaterThanOrEqual(25);

    const resourcesRes = await client.listResources();
    expect(resourcesRes.resources.map((r) => r.uri)).toContain(
      "dsa://learning/session",
    );

    // Step 1 created incrementally
    await client.callTool({
      name: "create_array",
      arguments: { id: "nums", label: "nums", values: [10, 25, 7] },
    });
    await client.callTool({
      name: "create_pointer",
      arguments: { name: "i", arrayId: "nums", index: 0 },
    });
    await client.callTool({
      name: "create_variable",
      arguments: { name: "largest", value: 10 },
    });
    await client.callTool({
      name: "create_learning_session",
      arguments: {
        title: "Find Largest Element",
        initialStepTitle: "Initialize largest = 10",
        initialExplanation: "Assume the first element nums[0] = 10 is largest.",
      },
    });

    // Step 2
    await client.callTool({
      name: "move_pointer",
      arguments: { pointerId: "i", index: 1 },
    });
    await client.callTool({
      name: "set_variable",
      arguments: { name: "largest", value: 25 },
    });
    await client.callTool({
      name: "add_learning_step",
      arguments: {
        title: "Update largest to 25",
        explanation: "25 > 10 so update largest to 25.",
      },
    });

    const step2Ws = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "add_learning_step",
    );
    if (step2Ws.type === "dsa_state_update") {
      expect(step2Ws.learningSession?.steps).toHaveLength(2);
      expect(step2Ws.learningSession?.currentStepIndex).toBe(1);
    }

    // Student edits array value on Step 2 directly from palette via dsa_user_action
    ws.send(
      JSON.stringify({
        type: "dsa_user_action",
        toolName: "update_array_element",
        args: { arrayId: "nums", index: 1, value: 50 },
      }),
    );
    const editedWs = await waitForWsMessage(
      received,
      (m) =>
        m.type === "dsa_state_update" &&
        m.toolName === "update_array_element" &&
        m.state.structures.nums.elements[1].value === 50,
    );
    if (editedWs.type === "dsa_state_update") {
      expect(editedWs.learningSession?.steps[1].modifiedByUser).toBe(true);
    }

    // Navigate backward via browser WS learning_nav
    ws.send(JSON.stringify({ type: "learning_nav", action: "previous" }));
    const prevWs = await waitForWsMessage(
      received,
      (m) => m.type === "dsa_state_update" && m.toolName === "learning_previous",
    );
    if (prevWs.type === "dsa_state_update") {
      expect(prevWs.learningSession?.currentStepIndex).toBe(0);
      expect(prevWs.state.variables.largest.value).toBe(10);
    }

    // Navigate forward via MCP next_learning_step -> student edit (50) is preserved!
    const nextRes = parseToolJson(
      await client.callTool({ name: "next_learning_step", arguments: {} }),
    );
    expect(nextRes.state.structures.nums.elements[1].value).toBe(50);
    expect(nextRes.step.modifiedByUser).toBe(true);

    const learningRes = await client.readResource({
      uri: "dsa://learning/session",
    });
    const learningJson = JSON.parse((learningRes.contents[0] as any).text);
    expect(learningJson.progress.totalSteps).toBe(2);
    expect(learningJson.progress.currentStepModifiedByUser).toBe(true);
  });
});
