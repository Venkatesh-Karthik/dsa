/**
 * Cognora Customizer Panel Component
 *
 * True Liquid Glass Studio expanding from the side navbar.
 * Exposes all customizable features with exquisite typography and spatial balance.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { newElementWith } from "@excalidraw/element";

import {
  IconClose,
  IconPalette,
  IconTheme,
  IconGrid,
  IconTrash,
  IconLayers,
  IconDuplicate,
  IconAlignLeft,
  IconAlignCenter,
  IconAlignRight,
  IconDiamond,
  IconLine,
  IconEraser,
  IconFrame,
  IconLaser,
} from "./SmartZeroIcons";
import type { DrawingToolType } from "./SmartZeroDrawingToolbar";
import { SmartZeroPortal } from "../src/platform/ui/SmartZeroPortal";
import { SZ_LAYERS } from "../src/platform/constants/layers";
import { resolveDomOwnership } from "../src/platform/utils/domOwnership";

import "./SmartZeroCustomizerPanel.scss";

export interface SmartZeroCustomizerPanelProps {
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  activeTool: string;
  onSelectTool: (tool: DrawingToolType) => void;
  onClose: () => void;
}

export type CognoraCustomizerPanelProps = SmartZeroCustomizerPanelProps;

// Curated High-Aesthetic Color Sets
const STROKE_COLORS = [
  { label: "Ink Black", color: "#1e1e1e" },
  { label: "Crimson Red", color: "#e03131" },
  { label: "Emerald Green", color: "#2f9e44" },
  { label: "Cobalt Blue", color: "#1971c2" },
  { label: "Amber Orange", color: "#f59f00" },
  { label: "Grape Violet", color: "#7950f2" },
  { label: "Pure White", color: "#ffffff" },
];

const FILL_COLORS = [
  { label: "Transparent", color: "transparent" },
  { label: "Pure White", color: "#ffffff" },
  { label: "Soft Red", color: "#ffc9c9" },
  { label: "Soft Green", color: "#b2f2bb" },
  { label: "Soft Blue", color: "#a5d8ff" },
  { label: "Soft Amber", color: "#ffec99" },
  { label: "Soft Violet", color: "#d0bfff" },
];

const CANVAS_COLORS = [
  { label: "Default Paper", color: "#f8fafc" },
  { label: "Pure White", color: "#ffffff" },
  { label: "Warm Parchment", color: "#fefae0" },
  { label: "Dark Slate", color: "#1e293b" },
  { label: "Midnight Navy", color: "#0f172a" },
];

type CustomizerTab = "style" | "shapes" | "text" | "canvas";

export const SmartZeroCustomizerPanel: React.FC<SmartZeroCustomizerPanelProps> = ({
  excalidrawAPI,
  activeTool,
  onSelectTool,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<CustomizerTab>("style");
  const [panelBounds, setPanelBounds] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({
    top: 76,
    left: 78,
    width: 320,
    maxHeight: 520,
  });

  // Canvas / Element synced state
  const [strokeColor, setStrokeColor] = useState("#1e1e1e");
  const [fillColor, setFillColor] = useState("transparent");
  const [fillStyle, setFillStyle] = useState<"solid" | "hachure" | "cross-hatch">("solid");
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [strokeStyle, setStrokeStyle] = useState<"solid" | "dashed" | "dotted">("solid");
  const [roughness, setRoughness] = useState<number>(1);
  const [roundness, setRoundness] = useState<"sharp" | "round">("round");
  const [opacity, setOpacity] = useState<number>(100);
  const [fontFamily, setFontFamily] = useState<number>(1);
  const [fontSize, setFontSize] = useState<number>(20);
  const [textAlign, setTextAlign] = useState<"left" | "center" | "right">("left");
  const [arrowType, setArrowType] = useState<"sharp" | "round" | "elbow">("round");
  const [gridEnabled, setGridEnabled] = useState(false);
  const [canvasBg, setCanvasBg] = useState("#f8fafc");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [selectedCount, setSelectedCount] = useState<number>(0);

  // Sync state from Excalidraw
  const syncState = useCallback(() => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const appState = excalidrawAPI.getAppState();
    const elements = excalidrawAPI.getSceneElements();

    if (appState) {
      if (appState.currentItemStrokeColor) setStrokeColor(appState.currentItemStrokeColor);
      if (appState.currentItemBackgroundColor) setFillColor(appState.currentItemBackgroundColor);
      if (appState.currentItemFillStyle) setFillStyle(appState.currentItemFillStyle as any);
      if ((appState as any).currentItemStrokeWidth) setStrokeWidth((appState as any).currentItemStrokeWidth);
      if (appState.currentItemStrokeStyle) setStrokeStyle(appState.currentItemStrokeStyle as any);
      if (typeof appState.currentItemRoughness === "number") setRoughness(appState.currentItemRoughness);
      if (appState.currentItemRoundness) setRoundness(appState.currentItemRoundness as any);
      if (typeof appState.currentItemOpacity === "number") setOpacity(appState.currentItemOpacity);
      if (appState.currentItemFontFamily) setFontFamily(appState.currentItemFontFamily);
      if (appState.currentItemFontSize) setFontSize(appState.currentItemFontSize);
      if (appState.currentItemTextAlign) setTextAlign(appState.currentItemTextAlign as any);
      if (appState.currentItemArrowType) setArrowType(appState.currentItemArrowType as any);
      if (appState.viewBackgroundColor) setCanvasBg(appState.viewBackgroundColor);
      if (appState.theme) setTheme(appState.theme);
      setGridEnabled(Boolean(appState.gridSize));

      const selectedIds = appState.selectedElementIds || {};
      const count = Object.values(selectedIds).filter(Boolean).length;
      setSelectedCount(count);

      // If elements are selected, sync properties from first selected element
      if (count > 0) {
        const firstSelected = elements.find((el) => selectedIds[el.id]);
        if (firstSelected) {
          if (firstSelected.strokeColor) setStrokeColor(firstSelected.strokeColor);
          if (firstSelected.backgroundColor) setFillColor(firstSelected.backgroundColor);
          if (firstSelected.fillStyle) setFillStyle(firstSelected.fillStyle as any);
          if (firstSelected.strokeWidth) setStrokeWidth(firstSelected.strokeWidth);
          if (firstSelected.strokeStyle) setStrokeStyle(firstSelected.strokeStyle as any);
          if (typeof firstSelected.roughness === "number") setRoughness(firstSelected.roughness);
          if (typeof firstSelected.opacity === "number") setOpacity(firstSelected.opacity);
        }
      }
    }
  }, [excalidrawAPI]);

  useEffect(() => {
    syncState();
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const unsub = excalidrawAPI.onChange(() => {
      syncState();
    });
    return () => {
      unsub();
    };
  }, [excalidrawAPI, syncState]);

  // Dynamic viewport and bottom-control boundary positioning
  useEffect(() => {
    const { doc, win } = resolveDomOwnership(panelRef.current);
    if (!doc || !win) return;

    const updateLayoutBounds = () => {
      const vw = win.innerWidth || 1280;
      const vh = win.innerHeight || 800;

      const toolbarEl = doc.querySelector(".cognora-drawing-toolbar") as HTMLElement | null;
      const headerEl = doc.querySelector(
        '[data-testid="app-shell-navbar"], .cognora-header',
      ) as HTMLElement | null;
      const pagesEl = doc.querySelector(".whiteboard-pages-bar-container") as HTMLElement | null;
      const zoomEl = doc.querySelector(".cognora-zoom-controls") as HTMLElement | null;

      const toolbarRect = toolbarEl?.getBoundingClientRect();
      const headerRect = headerEl?.getBoundingClientRect();
      const pagesRect = pagesEl?.getBoundingClientRect();
      const zoomRect = zoomEl?.getBoundingClientRect();

      const width = Math.min(320, Math.max(240, vw - 24));
      const minTop =
        headerRect && headerRect.height > 0 ? Math.round(headerRect.bottom + 10) : 16;
      const top = Math.max(
        minTop,
        toolbarRect && toolbarRect.height > 0 ? Math.round(toolbarRect.top) : 76,
      );

      const rawLeft =
        toolbarRect && toolbarRect.width > 0 ? Math.round(toolbarRect.right + 12) : 78;
      const left = Math.max(12, Math.min(rawLeft, vw - width - 12));

      let bottomLimit = vh - 16;
      if (pagesRect && pagesRect.height > 0 && pagesRect.left < left + width) {
        bottomLimit = Math.min(bottomLimit, Math.round(pagesRect.top - 12));
      }
      if (zoomRect && zoomRect.height > 0 && zoomRect.left < left + width) {
        bottomLimit = Math.min(bottomLimit, Math.round(zoomRect.top - 12));
      }

      const maxHeight = Math.max(220, bottomLimit - top);
      setPanelBounds({ top, left, width, maxHeight });
    };

    updateLayoutBounds();
    win.addEventListener("resize", updateLayoutBounds);
    win.addEventListener("scroll", updateLayoutBounds, true);
    return () => {
      win.removeEventListener("resize", updateLayoutBounds);
      win.removeEventListener("scroll", updateLayoutBounds, true);
    };
  }, [selectedCount, activeTab]);

  // Click outside and Escape handling using app.ownerDocument / ownerWindow per user rules
  useEffect(() => {
    const { doc, win } = resolveDomOwnership(panelRef.current);
    if (!doc || !win) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest(".cognora-drawing-toolbar")) return;
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    doc.addEventListener("pointerdown", handlePointerDown);
    win.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown);
      win.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Helper to mutate scene properties with undo capture
  const applyProperty = useCallback(
    (
      propKey: string,
      propValue: any,
      appStateKey: string,
      actionName?: string,
    ) => {
      if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
      const appState = excalidrawAPI.getAppState();
      const elements = excalidrawAPI.getSceneElements();
      const selectedIds = appState.selectedElementIds || {};
      const hasSelection = Object.values(selectedIds).some(Boolean);

      let updatedElements = elements;
      if (hasSelection) {
        updatedElements = elements.map((el) => {
          if (selectedIds[el.id]) {
            if (propKey === "roundness") {
              const roundnessVal =
                propValue === "round" ? { type: 3 } : null;
              return newElementWith(el, { roundness: roundnessVal as any });
            }
            return newElementWith(el, { [propKey]: propValue });
          }
          return el;
        });
      }

      excalidrawAPI.updateScene({
        elements: updatedElements,
        appState: {
          [appStateKey]: propValue,
        } as any,
      });

      const app = (excalidrawAPI as any).app;
      if (app && app.actionManager && actionName && app.actionManager.actions[actionName]) {
        try {
          app.actionManager.executeAction(
            app.actionManager.actions[actionName],
            "api",
            { [appStateKey]: propValue },
          );
        } catch {
          // Handled
        }
      }
    },
    [excalidrawAPI],
  );

  // Property handlers
  const handleStrokeColorChange = (color: string) => {
    setStrokeColor(color);
    applyProperty("strokeColor", color, "currentItemStrokeColor", "changeStrokeColor");
  };

  const handleFillColorChange = (color: string) => {
    setFillColor(color);
    applyProperty("backgroundColor", color, "currentItemBackgroundColor", "changeBackgroundColor");
  };

  const handleFillStyleChange = (style: "solid" | "hachure" | "cross-hatch") => {
    setFillStyle(style);
    applyProperty("fillStyle", style, "currentItemFillStyle", "changeFillStyle");
  };

  const handleStrokeWidthChange = (width: number) => {
    setStrokeWidth(width);
    applyProperty("strokeWidth", width, "currentItemStrokeWidth", "changeStrokeWidth");
  };

  const handleStrokeStyleChange = (style: "solid" | "dashed" | "dotted") => {
    setStrokeStyle(style);
    applyProperty("strokeStyle", style, "currentItemStrokeStyle", "changeStrokeStyle");
  };

  const handleRoughnessChange = (rough: number) => {
    setRoughness(rough);
    applyProperty("roughness", rough, "currentItemRoughness", "changeSloppiness");
  };

  const handleRoundnessChange = (round: "sharp" | "round") => {
    setRoundness(round);
    applyProperty("roundness", round, "currentItemRoundness", "changeRoundness");
  };

  const handleOpacityChange = (val: number) => {
    setOpacity(val);
    applyProperty("opacity", val, "currentItemOpacity", "changeOpacity");
  };

  const handleFontFamilyChange = (fam: number) => {
    setFontFamily(fam);
    applyProperty("fontFamily", fam, "currentItemFontFamily", "changeFontFamily");
  };

  const handleFontSizeChange = (size: number) => {
    setFontSize(size);
    applyProperty("fontSize", size, "currentItemFontSize", "changeFontSize");
  };

  const handleTextAlignChange = (align: "left" | "center" | "right") => {
    setTextAlign(align);
    applyProperty("textAlign", align, "currentItemTextAlign", "changeTextAlign");
  };

  const handleArrowTypeChange = (type: "sharp" | "round" | "elbow") => {
    setArrowType(type);
    applyProperty("arrowType", type, "currentItemArrowType", "changeArrowType");
  };

  const handleToggleGrid = () => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const next = !gridEnabled;
    setGridEnabled(next);
    excalidrawAPI.updateScene({
      appState: {
        gridSize: next ? 20 : null,
      } as any,
    });
  };

  const handleCanvasBgChange = (color: string) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    setCanvasBg(color);
    excalidrawAPI.updateScene({
      appState: {
        viewBackgroundColor: color,
      },
    });
  };

  const handleToggleTheme = () => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    excalidrawAPI.updateScene({
      appState: {
        theme: next,
      },
    });
  };

  const executeExcalidrawAction = (actionName: string) => {
    if (!excalidrawAPI || excalidrawAPI.isDestroyed) return;
    const app = (excalidrawAPI as any).app;
    if (app && app.actionManager && app.actionManager.actions[actionName]) {
      app.actionManager.executeAction(app.actionManager.actions[actionName], "api");
    }
  };

  const { doc, win } = resolveDomOwnership(panelRef.current);

  const panelNode = (
    <div
      ref={panelRef}
      className="cognora-customizer-panel sz-glass-elevated"
      data-purpose="canvas-customizer-studio"
      role="dialog"
      aria-label="Canvas and Tool Customization Studio"
      style={{
        position: "fixed",
        top: `${panelBounds.top}px`,
        left: `${panelBounds.left}px`,
        width: `${panelBounds.width}px`,
        maxHeight: `${panelBounds.maxHeight}px`,
        zIndex: SZ_LAYERS.PANELS,
        pointerEvents: "auto",
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="cognora-customizer-panel__header">
        <div className="cognora-customizer-panel__title-wrap">
          <IconPalette size={16} color="var(--cognora-accent, #2563eb)" />
          <h3 className="cognora-customizer-panel__title">Canvas Studio</h3>
        </div>
        <button
          type="button"
          className="cognora-customizer-panel__close-btn"
          onClick={onClose}
          title="Close (Esc)"
          aria-label="Close Studio"
        >
          <IconClose size={13} />
        </button>
      </div>

      {/* Contextual Selection Glass Banner */}
      {selectedCount > 0 && (
        <div className="cognora-customizer-panel__selection-banner">
          <div className="cognora-customizer-panel__selection-info">
            <span className="selection-dot" />
            <span>{selectedCount} {selectedCount === 1 ? "element" : "elements"} selected</span>
          </div>
          <div className="cognora-customizer-panel__selection-actions">
            <button
              type="button"
              title="Bring to Front"
              onClick={() => executeExcalidrawAction("bringToFront")}
            >
              <IconLayers size={13} />
            </button>
            <button
              type="button"
              title="Send to Back"
              onClick={() => executeExcalidrawAction("sendToBack")}
            >
              <IconLayers size={13} style={{ transform: "rotate(180deg)" }} />
            </button>
            <button
              type="button"
              title="Duplicate"
              onClick={() => executeExcalidrawAction("duplicateSelection")}
            >
              <IconDuplicate size={13} />
            </button>
            <button
              type="button"
              className="danger"
              title="Delete"
              onClick={() => executeExcalidrawAction("deleteSelectedElements")}
            >
              <IconTrash size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="cognora-customizer-panel__tabs" role="tablist">
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "style" ? "active" : ""
          }`}
          onClick={() => setActiveTab("style")}
        >
          Style
        </button>
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "shapes" ? "active" : ""
          }`}
          onClick={() => setActiveTab("shapes")}
        >
          Shapes
        </button>
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "text" ? "active" : ""
          }`}
          onClick={() => setActiveTab("text")}
        >
          Typography
        </button>
        <button
          type="button"
          className={`cognora-customizer-panel__tab-btn ${
            activeTab === "canvas" ? "active" : ""
          }`}
          onClick={() => setActiveTab("canvas")}
        >
          Canvas
        </button>
      </div>

      {/* Tab Content */}
      <div className="cognora-customizer-panel__content">
        {/* ============================================================== */}
        {/* TAB 1: STYLE */}
        {/* ============================================================== */}
        {activeTab === "style" && (
          <>
            {/* Stroke / Pen Color */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Stroke Color</span>
                <span className="cognora-customizer-panel__section-val">{strokeColor}</span>
              </div>
              <div className="cognora-customizer-panel__swatches-row">
                {STROKE_COLORS.map(({ label, color }) => (
                  <button
                    key={color}
                    type="button"
                    className={`cognora-customizer-panel__swatch ${
                      strokeColor.toLowerCase() === color.toLowerCase() ? "active" : ""
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => handleStrokeColorChange(color)}
                    title={label}
                  />
                ))}
                {/* Custom Color Pipette */}
                <label
                  className="cognora-customizer-panel__custom-picker-btn"
                  title="Pick custom stroke color"
                >
                  <IconPalette size={13} color="#64748b" />
                  <input
                    type="color"
                    value={strokeColor.startsWith("#") ? strokeColor : "#1e1e1e"}
                    onChange={(e) => handleStrokeColorChange(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {/* Fill Color */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Fill Color</span>
                <span className="cognora-customizer-panel__section-val">
                  {fillColor === "transparent" ? "None" : fillColor}
                </span>
              </div>
              <div className="cognora-customizer-panel__swatches-row">
                {FILL_COLORS.map(({ label, color }) => (
                  <button
                    key={color}
                    type="button"
                    className={`cognora-customizer-panel__swatch ${
                      color === "transparent" ? "transparent" : ""
                    } ${
                      fillColor.toLowerCase() === color.toLowerCase() ? "active" : ""
                    }`}
                    style={{
                      backgroundColor: color === "transparent" ? undefined : color,
                    }}
                    onClick={() => handleFillColorChange(color)}
                    title={label}
                  />
                ))}
                {/* Custom Fill Pipette */}
                <label
                  className="cognora-customizer-panel__custom-picker-btn"
                  title="Pick custom fill color"
                >
                  <IconPalette size={13} color="#64748b" />
                  <input
                    type="color"
                    value={fillColor.startsWith("#") ? fillColor : "#ffffff"}
                    onChange={(e) => handleFillColorChange(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {/* Fill Style */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Fill Style</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fillStyle === "solid" ? "active" : ""
                  }`}
                  onClick={() => handleFillStyleChange("solid")}
                >
                  Solid
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fillStyle === "hachure" ? "active" : ""
                  }`}
                  onClick={() => handleFillStyleChange("hachure")}
                >
                  Hachure
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fillStyle === "cross-hatch" ? "active" : ""
                  }`}
                  onClick={() => handleFillStyleChange("cross-hatch")}
                >
                  Cross-hatch
                </button>
              </div>
            </div>

            {/* Stroke Width */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Stroke Width</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 1 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(1)}
                  title="Thin (1px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="1" /></svg>
                  </span>
                  <span>1px</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 2 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(2)}
                  title="Normal (2px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="2" /></svg>
                  </span>
                  <span>2px</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 4 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(4)}
                  title="Bold (4px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="3.5" /></svg>
                  </span>
                  <span>4px</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeWidth === 8 ? "active" : ""
                  }`}
                  onClick={() => handleStrokeWidthChange(8)}
                  title="Extra Bold (8px)"
                >
                  <span className="cognora-customizer-panel__line-preview">
                    <svg width="28" height="4"><line x1="0" y1="2" x2="28" y2="2" stroke="currentColor" strokeWidth="5.5" /></svg>
                  </span>
                  <span>8px</span>
                </button>
              </div>
            </div>

            {/* Stroke Style */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Stroke Style</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeStyle === "solid" ? "active" : ""
                  }`}
                  onClick={() => handleStrokeStyleChange("solid")}
                >
                  <svg width="32" height="4"><line x1="0" y1="2" x2="32" y2="2" stroke="currentColor" strokeWidth="2" /></svg>
                  <span>Solid</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeStyle === "dashed" ? "active" : ""
                  }`}
                  onClick={() => handleStrokeStyleChange("dashed")}
                >
                  <svg width="32" height="4"><line x1="0" y1="2" x2="32" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray="5 3" /></svg>
                  <span>Dashed</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    strokeStyle === "dotted" ? "active" : ""
                  }`}
                  onClick={() => handleStrokeStyleChange("dotted")}
                >
                  <svg width="32" height="4"><line x1="0" y1="2" x2="32" y2="2" stroke="currentColor" strokeWidth="2.5" strokeDasharray="2 3" strokeLinecap="round" /></svg>
                  <span>Dotted</span>
                </button>
              </div>
            </div>

            {/* Sloppiness / Roughness */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Roughness</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roughness === 0 ? "active" : ""
                  }`}
                  onClick={() => handleRoughnessChange(0)}
                >
                  Architect
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roughness === 1 ? "active" : ""
                  }`}
                  onClick={() => handleRoughnessChange(1)}
                >
                  Artist
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roughness === 2 ? "active" : ""
                  }`}
                  onClick={() => handleRoughnessChange(2)}
                >
                  Cartoonist
                </button>
              </div>
            </div>

            {/* Corners / Edges */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Corners</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roundness === "sharp" ? "active" : ""
                  }`}
                  onClick={() => handleRoundnessChange("sharp")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 20V4H20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" /></svg>
                  <span>Sharp</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    roundness === "round" ? "active" : ""
                  }`}
                  onClick={() => handleRoundnessChange("round")}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 20V12C4 7.58 7.58 4 12 4H20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg>
                  <span>Round</span>
                </button>
              </div>
            </div>

            {/* Opacity */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Opacity</span>
              </div>
              <div className="cognora-customizer-panel__slider-wrap">
                <input
                  type="range"
                  min="10"
                  max="100"
                  step="5"
                  value={opacity}
                  onChange={(e) => handleOpacityChange(Number(e.target.value))}
                />
                <span className="cognora-customizer-panel__opacity-pill">{opacity}%</span>
              </div>
            </div>
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 2: SHAPES & TOOLS */}
        {/* ============================================================== */}
        {activeTab === "shapes" && (
          <>
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Additional Tools</span>
              </div>
              <div className="cognora-customizer-panel__tools-grid">
                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "diamond" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("diamond");
                    onClose();
                  }}
                >
                  <IconDiamond size={16} />
                  <span>Diamond</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "line" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("line");
                    onClose();
                  }}
                >
                  <IconLine size={16} />
                  <span>Straight Line</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "eraser" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("eraser");
                    onClose();
                  }}
                >
                  <IconEraser size={16} />
                  <span>Eraser</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "frame" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("frame");
                    onClose();
                  }}
                >
                  <IconFrame size={16} />
                  <span>Frame</span>
                </button>

                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    activeTool === "laser" ? "active" : ""
                  }`}
                  onClick={() => {
                    onSelectTool("laser");
                    onClose();
                  }}
                  style={{ gridColumn: "span 2" }}
                >
                  <IconLaser size={16} />
                  <span>Laser Pointer</span>
                </button>
              </div>
            </div>

            {/* Arrow Routing */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Arrow Routing</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    arrowType === "sharp" ? "active" : ""
                  }`}
                  onClick={() => handleArrowTypeChange("sharp")}
                >
                  Straight
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    arrowType === "round" ? "active" : ""
                  }`}
                  onClick={() => handleArrowTypeChange("round")}
                >
                  Curved
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    arrowType === "elbow" ? "active" : ""
                  }`}
                  onClick={() => handleArrowTypeChange("elbow")}
                >
                  Elbow (90°)
                </button>
              </div>
            </div>
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 3: TYPOGRAPHY */}
        {/* ============================================================== */}
        {activeTab === "text" && (
          <>
            {/* Font Family */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Font Family</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 1 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(1)}
                  style={{ fontFamily: "Virgil, cursive" }}
                >
                  Handwritten
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 2 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(2)}
                  style={{ fontFamily: "sans-serif" }}
                >
                  Normal
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 3 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(3)}
                >
                  Heading
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontFamily === 4 ? "active" : ""
                  }`}
                  onClick={() => handleFontFamilyChange(4)}
                  style={{ fontFamily: "monospace" }}
                >
                  Code
                </button>
              </div>
            </div>

            {/* Font Size */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Font Size</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 16 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(16)}
                >
                  Small
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 20 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(20)}
                >
                  Medium
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 28 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(28)}
                >
                  Large
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    fontSize === 36 ? "active" : ""
                  }`}
                  onClick={() => handleFontSizeChange(36)}
                >
                  X-Large
                </button>
              </div>
            </div>

            {/* Text Alignment */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Alignment</span>
              </div>
              <div className="cognora-customizer-panel__segmented">
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    textAlign === "left" ? "active" : ""
                  }`}
                  onClick={() => handleTextAlignChange("left")}
                >
                  <IconAlignLeft size={14} />
                  <span>Left</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    textAlign === "center" ? "active" : ""
                  }`}
                  onClick={() => handleTextAlignChange("center")}
                >
                  <IconAlignCenter size={14} />
                  <span>Center</span>
                </button>
                <button
                  type="button"
                  className={`cognora-customizer-panel__seg-btn ${
                    textAlign === "right" ? "active" : ""
                  }`}
                  onClick={() => handleTextAlignChange("right")}
                >
                  <IconAlignRight size={14} />
                  <span>Right</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 4: CANVAS */}
        {/* ============================================================== */}
        {activeTab === "canvas" && (
          <>
            {/* Canvas Surface Color */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Canvas Surface</span>
                <span className="cognora-customizer-panel__section-val">{canvasBg}</span>
              </div>
              <div className="cognora-customizer-panel__swatches-row">
                {CANVAS_COLORS.map(({ label, color }) => (
                  <button
                    key={color}
                    type="button"
                    className={`cognora-customizer-panel__swatch ${
                      canvasBg.toLowerCase() === color.toLowerCase() ? "active" : ""
                    }`}
                    style={{ backgroundColor: color }}
                    onClick={() => handleCanvasBgChange(color)}
                    title={label}
                  />
                ))}
              </div>
            </div>

            {/* Grid & Theme */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Environment</span>
              </div>
              <div className="cognora-customizer-panel__tools-grid">
                <button
                  type="button"
                  className={`cognora-customizer-panel__tool-card ${
                    gridEnabled ? "active" : ""
                  }`}
                  onClick={handleToggleGrid}
                >
                  <IconGrid size={15} />
                  <span>{gridEnabled ? "Grid On" : "Grid Off"}</span>
                </button>

                <button
                  type="button"
                  className="cognora-customizer-panel__tool-card"
                  onClick={handleToggleTheme}
                >
                  <IconTheme size={15} />
                  <span>{theme === "dark" ? "Dark Mode" : "Light Mode"}</span>
                </button>
              </div>
            </div>

            {/* Clear Board */}
            <div className="cognora-customizer-panel__section">
              <div className="cognora-customizer-panel__section-header">
                <span className="cognora-customizer-panel__section-title">Canvas Board</span>
              </div>
              <button
                type="button"
                className="cognora-customizer-panel__tool-card"
                style={{ width: "100%", justifyContent: "center", color: "#dc2626" }}
                onClick={() => {
                  if (confirm("Are you sure you want to clear the canvas?")) {
                    excalidrawAPI?.updateScene({ elements: [] });
                    onClose();
                  }
                }}
              >
                <IconTrash size={15} color="#dc2626" />
                <span>Clear Entire Canvas</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <SmartZeroPortal ownerDocument={doc} ownerWindow={win}>
      {panelNode}
    </SmartZeroPortal>
  );
};

export const CognoraCustomizerPanel = SmartZeroCustomizerPanel;
export default SmartZeroCustomizerPanel;
