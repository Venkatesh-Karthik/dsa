import React from "react";
import { SZ_LAYERS } from "../src/platform/constants/layers";
import { glassSurfaceStyle, SZ_GLASS } from "../src/platform/constants/liquidGlass";

export interface SmartZeroErrorBoundaryProps {
  children: React.ReactNode;
  componentName?: string;
  fallback?: React.ReactNode;
  onReset?: () => void;
}

export type CognoraErrorBoundaryProps = SmartZeroErrorBoundaryProps;

export interface SmartZeroErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export type CognoraErrorBoundaryState = SmartZeroErrorBoundaryState;

export class SmartZeroErrorBoundary extends React.Component<
  SmartZeroErrorBoundaryProps,
  SmartZeroErrorBoundaryState
> {
  state: SmartZeroErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): SmartZeroErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error(
      `[SMART_ZERO][ERROR] Subsystem crash caught in <${
        this.props.componentName || "SmartZeroSubsystem"
      }>:`,
      error,
      errorInfo,
    );
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div
          className="smart-zero-error-boundary sz-glass-modal"
          style={{
            ...glassSurfaceStyle("modal"),
            padding: "14px 18px",
            borderRadius: SZ_GLASS.radiusMd,
            background:
              "linear-gradient(145deg, rgba(254, 242, 242, 0.88), rgba(254, 226, 226, 0.72))",
            border: "1px solid rgba(248, 113, 113, 0.45)",
            color: "#b91c1c",
            fontSize: "13px",
            lineHeight: "1.45",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            margin: "8px",
            maxWidth: "380px",
            position: "relative",
            zIndex: SZ_LAYERS.CRITICAL_OVERLAYS,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontWeight: 600,
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span>
              {this.props.componentName || "Smart Zero Component"} Recovered
            </span>
          </div>
          <div
            style={{
              fontSize: "11px",
              color: "rgba(255, 255, 255, 0.7)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={this.state.error?.message}
          >
            {this.state.error?.message ||
              "An unexpected error occurred in this panel."}
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            style={{
              alignSelf: "flex-start",
              padding: "4px 10px",
              fontSize: "12px",
              fontWeight: 500,
              borderRadius: "6px",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              background: "rgba(255, 255, 255, 0.1)",
              color: "#ffffff",
              cursor: "pointer",
              transition: "background 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.2)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.1)";
            }}
          >
            Retry Component
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export const CognoraErrorBoundary = SmartZeroErrorBoundary;
export type CognoraErrorBoundary = SmartZeroErrorBoundary;
export default SmartZeroErrorBoundary;
