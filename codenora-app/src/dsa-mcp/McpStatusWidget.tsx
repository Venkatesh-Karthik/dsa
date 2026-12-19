/**
 * DSA Notebook — Unobtrusive MCP Status Pill & Connection Modal
 *
 * Shows live bridge & external MCP agent status in the whiteboard header and
 * lets users copy ready-to-paste STDIO or Streamable HTTP configs for Claude,
 * Gemini CLI, or Cursor without supplying any API keys.
 */

import React, { useEffect, useState } from "react";

import { SmartZeroModal } from "../platform/ui/SmartZeroModal";
import { SZ_GLASS } from "../platform/constants/liquidGlass";
import type { DsaMcpBridgeStatus } from "./useDsaMcpBridge";

export interface McpStatusWidgetProps {
  status: DsaMcpBridgeStatus;
  notebookTitle?: string;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenDevInspector?: () => void;
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export const McpStatusWidget: React.FC<McpStatusWidgetProps> = ({
  status,
  notebookTitle = "DSA Notebook",
  isOpen: controlledOpen,
  onOpenChange,
  onOpenDevInspector,
  ownerDocument,
  ownerWindow,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recentToolPulse, setRecentToolPulse] = useState(false);

  const isOpen = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setIsOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!status.lastToolEvent) return;
    setRecentToolPulse(true);
    const timer = setTimeout(() => setRecentToolPulse(false), 1800);
    return () => clearTimeout(timer);
  }, [status.lastToolEvent]);

  const structuresCount = status.dsaState
    ? Object.keys(status.dsaState.structures).length
    : 0;
  const pointersCount = status.dsaState
    ? Object.keys(status.dsaState.pointers).length
    : 0;
  const variablesCount = status.dsaState
    ? Object.keys(status.dsaState.variables).length
    : 0;

  const isAgentActive = status.activeMcpClients > 0;
  const dotColor = !status.bridgeConnected
    ? "#a1a1aa"
    : isAgentActive
      ? "#16a34a"
      : "#2563eb";
  const labelText = !status.bridgeConnected
    ? "Offline"
    : isAgentActive
      ? "AI connected"
      : "AI ready";

  const stdioSnippet = JSON.stringify(
    {
      mcpServers: {
        "dsa-notebook": {
          command: "node",
          args: ["<PATH_TO_REPO>/dist/mcp-stdio.mjs"],
          env: {
            DSA_NOTEBOOK_URL: status.httpEndpointUrl.replace(/\/mcp$/, ""),
          },
        },
      },
    },
    null,
    2,
  );

  const httpSnippet = JSON.stringify(
    {
      mcpServers: {
        "dsa-notebook": {
          type: "http",
          url: status.httpEndpointUrl,
        },
      },
    },
    null,
    2,
  );

  const copyText = async (key: string, text: string) => {
    try {
      await ownerWindow?.navigator?.clipboard?.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="mcp-status-btn"
        onClick={() => setIsOpen(true)}
        title="Connect an external AI agent via MCP"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          height: "28px",
          padding: "0 10px",
          fontSize: "12px",
          fontWeight: 500,
          color: "#18181b",
          background: "#ffffff",
          border: "1px solid #e4e4e7",
          borderRadius: "9999px",
          cursor: "pointer",
          whiteSpace: "nowrap",
          boxShadow: recentToolPulse
            ? "0 0 0 2px rgba(22, 163, 74, 0.2)"
            : undefined,
          transition: "box-shadow 0.2s ease",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: "7px",
            height: "7px",
            borderRadius: "50%",
            backgroundColor: dotColor,
            boxShadow: recentToolPulse
              ? `0 0 0 4px ${dotColor}33`
              : undefined,
            transition: "box-shadow 0.2s ease",
          }}
        />
        <span>{labelText}</span>
      </button>

      <SmartZeroModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Connect an AI tutor"
        subtitle={`Workspace: ${notebookTitle}`}
        maxWidth={540}
        testId="mcp-connection-modal"
        ownerDocument={ownerDocument}
        ownerWindow={ownerWindow}
        footer={
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {onOpenDevInspector && (
              <button
                type="button"
                data-testid="modal-open-dev-inspector-btn"
                onClick={() => {
                  setIsOpen(false);
                  onOpenDevInspector();
                }}
                style={{
                  padding: "7px 12px",
                  fontSize: "12.5px",
                  fontWeight: 500,
                  color: "#52525b",
                  backgroundColor: "#f4f4f5",
                  border: "1px solid #e4e4e7",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                Developer inspector
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{
                padding: "7px 14px",
                fontSize: "12.5px",
                fontWeight: 600,
                color: "#ffffff",
                backgroundColor: "#2563eb",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
              }}
            >
              Done
            </button>
          </div>
        }
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "14px",
            fontSize: "13px",
            color: "#1e293b",
          }}
        >
          <div
            style={{
              padding: "10px 12px",
              borderRadius: "10px",
              backgroundColor: "#f8fafc",
              border: "1px solid #e2e8f0",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <div>
                <strong>Bridge:</strong>{" "}
                {status.bridgeConnected ? "Connected" : "Reconnecting..."}{" "}
                · <strong>Live State:</strong> {structuresCount} arrays,{" "}
                {pointersCount} pointers, {variablesCount} variables
              </div>
              {status.lastToolEvent && (
                <span style={{ fontSize: "11.5px", color: "#059669", fontWeight: 600 }}>
                  Last tool: <code>{status.lastToolEvent.tool}</code>
                </span>
              )}
            </div>
            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
              Connected MCP clients automatically target your active open whiteboard tab.
              If you have multiple tabs open, agents can inspect or target{" "}
              <code>{status.sessionId}</code> via <code>list_sessions</code>.
            </div>
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "6px",
              }}
            >
              <strong>Option 1: Streamable HTTP (Zero Build)</strong>
              <button
                type="button"
                onClick={() => copyText("http", httpSnippet)}
                style={{
                  fontSize: "11.5px",
                  fontWeight: 600,
                  padding: "3px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  cursor: "pointer",
                }}
              >
                {copiedKey === "http" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#0f172a",
                color: "#e2e8f0",
                fontSize: "11.5px",
                overflowX: "auto",
              }}
            >
              {httpSnippet}
            </pre>
          </div>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "6px",
              }}
            >
              <strong>Option 2: STDIO (Claude Desktop / Gemini CLI / Cursor)</strong>
              <button
                type="button"
                onClick={() => copyText("stdio", stdioSnippet)}
                style={{
                  fontSize: "11.5px",
                  fontWeight: 600,
                  padding: "3px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  cursor: "pointer",
                }}
              >
                {copiedKey === "stdio" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <p style={{ margin: "0 0 6px", fontSize: "12px", color: "#475569" }}>
              Run <code>yarn build:mcp</code> once, then replace{" "}
              <code>&lt;PATH_TO_REPO&gt;</code> with this repository&apos;s
              absolute path. No LLM API key is required in DSA Notebook.
            </p>
            <pre
              style={{
                margin: 0,
                padding: "10px",
                borderRadius: "8px",
                backgroundColor: "#0f172a",
                color: "#e2e8f0",
                fontSize: "11.5px",
                overflowX: "auto",
              }}
            >
              {stdioSnippet}
            </pre>
          </div>
        </div>
      </SmartZeroModal>
    </>
  );
};
