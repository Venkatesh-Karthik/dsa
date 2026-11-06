import React, { useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import {
  IconSelect,
  IconHand,
  IconRectangle,
  IconEllipse,
  IconArrow,
  IconDraw,
  IconText,
  IconImage,
  IconDotsHorizontal,
} from "./SmartZeroIcons";
import {
  SmartZeroCustomizerPanel,
  CognoraCustomizerPanel,
} from "./SmartZeroCustomizerPanel";

export type DrawingToolType =
  | "selection"
  | "hand"
  | "rectangle"
  | "ellipse"
  | "arrow"
  | "freedraw"
  | "text"
  | "image"
  | "diamond"
  | "line"
  | "eraser"
  | "frame"
  | "laser";

export interface SmartZeroDrawingToolbarProps {
  activeTool: string;
  onSelectTool: (tool: DrawingToolType) => void;
  onOpenMoreTools?: () => void;
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  isCustomizerOpen?: boolean;
  onToggleCustomizer?: () => void;
  onCloseCustomizer?: () => void;
}

export type CognoraDrawingToolbarProps = SmartZeroDrawingToolbarProps;

export const SmartZeroDrawingToolbar: React.FC<
  SmartZeroDrawingToolbarProps
> = ({
  activeTool,
  onSelectTool,
  onOpenMoreTools,
  excalidrawAPI,
  isCustomizerOpen: controlledIsOpen,
  onToggleCustomizer,
  onCloseCustomizer,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isControlled = controlledIsOpen !== undefined;
  const isCustomizerOpen = isControlled ? controlledIsOpen : internalIsOpen;

  const handleToggle = () => {
    if (onToggleCustomizer) {
      onToggleCustomizer();
    } else {
      setInternalIsOpen((prev) => !prev);
    }
  };

  const handleClose = () => {
    if (onCloseCustomizer) {
      onCloseCustomizer();
    } else {
      setInternalIsOpen(false);
    }
  };
  return (
    <div
      className="cognora-drawing-toolbar"
      data-purpose="canvas-toolbox"
      role="toolbar"
      aria-label="Drawing tools"
    >
      {/* Select Cursor */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "selection" ? "active" : ""
        }`}
        onClick={() => onSelectTool("selection")}
        title="Select (1 or V)"
        aria-label="Select"
      >
        <IconSelect size={18} />
      </button>

      {/* Pan / Hand */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "hand" ? "active" : ""
        }`}
        onClick={() => onSelectTool("hand")}
        title="Hand Pan (H or Space)"
        aria-label="Hand Pan"
      >
        <IconHand size={18} />
      </button>

      {/* Rectangle */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "rectangle" ? "active" : ""
        }`}
        onClick={() => onSelectTool("rectangle")}
        title="Rectangle (R)"
        aria-label="Rectangle"
      >
        <IconRectangle size={18} />
      </button>

      {/* Ellipse */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "ellipse" ? "active" : ""
        }`}
        onClick={() => onSelectTool("ellipse")}
        title="Ellipse (O)"
        aria-label="Ellipse"
      >
        <IconEllipse size={18} />
      </button>

      {/* Arrow */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "arrow" ? "active" : ""
        }`}
        onClick={() => onSelectTool("arrow")}
        title="Arrow (A)"
        aria-label="Arrow"
      >
        <IconArrow size={18} />
      </button>

      {/* Pen / Pencil / Draw */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "freedraw" ? "active" : ""
        }`}
        onClick={() => onSelectTool("freedraw")}
        title="Draw / Pen (P)"
        aria-label="Draw"
      >
        <IconDraw size={18} />
      </button>

      {/* Text */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "text" ? "active" : ""
        }`}
        onClick={() => onSelectTool("text")}
        title="Text (T)"
        aria-label="Text"
      >
        <IconText size={18} />
      </button>

      {/* Image Upload */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          activeTool === "image" ? "active" : ""
        }`}
        onClick={() => onSelectTool("image")}
        title="Insert Image (9)"
        aria-label="Insert Image"
      >
        <IconImage size={18} />
      </button>

      {/* Separator */}
      <div className="cognora-drawing-toolbar__separator" />

      {/* Three Dots Expandable Customizer */}
      <button
        type="button"
        className={`cognora-drawing-toolbar__btn ${
          isCustomizerOpen ? "active" : ""
        }`}
        onClick={handleToggle}
        title="Customization Studio & Options (...)"
        aria-label="Customize and styling"
        aria-expanded={isCustomizerOpen}
      >
        <IconDotsHorizontal size={18} />
      </button>

      {/* Expandable Customizer Panel (rendered internally only if uncontrolled) */}
      {!isControlled && isCustomizerOpen && (
        <SmartZeroCustomizerPanel
          excalidrawAPI={excalidrawAPI}
          activeTool={activeTool}
          onSelectTool={onSelectTool}
          onClose={handleClose}
        />
      )}
    </div>
  );
};

export const CognoraDrawingToolbar = SmartZeroDrawingToolbar;
export default SmartZeroDrawingToolbar;
