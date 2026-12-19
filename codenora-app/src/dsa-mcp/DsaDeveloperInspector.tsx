import React from "react";

import type { DsaMcpBridgeStatus } from "./useDsaMcpBridge";

export interface DsaDeveloperInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  status: DsaMcpBridgeStatus;
}

export const DsaDeveloperInspector: React.FC<DsaDeveloperInspectorProps> = ({
  isOpen,
  onClose,
  status,
}) => {
  if (!isOpen) return null;

  const dsa = status.dsaState;
  const structuresCount = dsa ? Object.keys(dsa.structures).length : 0;
  const pointersCount = dsa ? Object.keys(dsa.pointers).length : 0;
  const variablesCount = dsa ? Object.keys(dsa.variables).length : 0;
  const annotationsCount = dsa ? dsa.userAnnotations.length : 0;

  return (
    <aside
      data-testid="dsa-developer-inspector"
      aria-label="Developer inspector"
      className="pointer-events-auto"
      style={{
        position: "absolute",
        top: "58px",
        right: "16px",
        width: "300px",
        maxHeight: "calc(100% - 140px)",
        zIndex: 26,
        display: "flex",
        flexDirection: "column",
        borderRadius: "12px",
        border: "1px solid #e4e4e7",
        background: "#ffffff",
        boxShadow: "0 1px 2px rgba(9, 9, 11, 0.04), 0 8px 24px rgba(9, 9, 11, 0.08)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "9px 12px",
          borderBottom: "1px solid #f4f4f5",
        }}
      >
        <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#18181b" }}>
          Developer inspector
        </span>
        <button
          type="button"
          data-testid="dev-inspector-close-btn"
          aria-label="Close developer inspector"
          onClick={onClose}
          style={{
            minWidth: "24px",
            minHeight: "24px",
            border: "none",
            background: "transparent",
            color: "#71717a",
            fontSize: "14px",
            cursor: "pointer",
            borderRadius: "6px",
          }}
        >
          ×
        </button>
      </div>

      <div
        style={{
          overflowY: "auto",
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          fontSize: "12px",
          color: "#18181b",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            gap: "4px 10px",
            padding: "8px 10px",
            borderRadius: "8px",
            background: "#fafafa",
            border: "1px solid #f4f4f5",
            fontSize: "11.5px",
          }}
        >
          <span style={{ color: "#71717a" }}>Bridge</span>
          <span>{status.bridgeConnected ? "Connected" : "Offline"}</span>
          <span style={{ color: "#71717a" }}>MCP clients</span>
          <span>{status.activeMcpClients}</span>
          <span style={{ color: "#71717a" }}>Session ID</span>
          <code style={{ fontSize: "11px", color: "#52525b" }}>{status.sessionId}</code>
          <span style={{ color: "#71717a" }}>Objects</span>
          <span>
            {structuresCount} arrays · {pointersCount} pointers · {variablesCount} vars · {annotationsCount} notes
          </span>
        </div>

        <div>
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#71717a", marginBottom: "5px" }}>
            Recent actions
          </div>
          {status.recentToolEvents.length === 0 ? (
            <div style={{ fontSize: "11.5px", color: "#a1a1aa" }}>
              No actions recorded yet.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
              {status.recentToolEvents.slice(0, 8).map((evt, idx) => (
                <div
                  key={`${evt.tool}-${evt.timestamp}-${idx}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "11px",
                    padding: "3px 6px",
                    borderRadius: "5px",
                    background: "#fafafa",
                  }}
                >
                  <code>{evt.tool}</code>
                  <span style={{ color: "#a1a1aa" }}>
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <details>
          <summary
            style={{
              cursor: "pointer",
              fontSize: "11.5px",
              fontWeight: 500,
              color: "#52525b",
            }}
          >
            Canonical state JSON
          </summary>
          <pre
            style={{
              margin: "6px 0 0",
              padding: "8px",
              borderRadius: "8px",
              background: "#fafafa",
              border: "1px solid #e4e4e7",
              fontSize: "10.5px",
              maxHeight: "220px",
              overflow: "auto",
              color: "#3f3f46",
            }}
          >
            {JSON.stringify(dsa ?? null, null, 2)}
          </pre>
        </details>
      </div>
    </aside>
  );
};
