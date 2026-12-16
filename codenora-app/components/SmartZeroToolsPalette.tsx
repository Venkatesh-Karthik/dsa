import React, { useRef, useEffect, useState, useMemo } from "react";

import {
  IconSparkles,
  IconInspect,
  IconEye,
  IconCode,
  IconEdit,
  IconAutoAlign,
  IconGraph,
  IconBinaryTree,
  IconSelect,
  IconHand,
  IconRectangle,
  IconDiamond,
  IconEllipse,
  IconArrow,
  IconLine,
  IconDraw,
  IconText,
  IconImage,
  IconEraser,
  IconFrame,
  IconGrid,
  IconTheme,
  IconTrash,
  IconFolder,
  IconSave,
  IconDownload,
  IconSearch,
  IconKeyboard,
  IconClose,
} from "./SmartZeroIcons";

import type { DrawingToolType } from "./SmartZeroDrawingToolbar";
import {
  VisualElementRegistry,
  type VisualElementCategory,
} from "../ai/visual-elements/element-registry";
import { SmartZeroPortal } from "../src/platform/ui/SmartZeroPortal";

const ELEMENT_CATEGORY_LABELS: Record<VisualElementCategory, string> = {
  basic_shapes: "Library · Basic Shapes",
  flowchart: "Library · Flowchart",
  tables: "Library · Tables",
  containers: "Library · Containers",
  swimlanes: "Library · Swimlanes",
  connectors: "Library · Connectors",
  timeline: "Library · Timeline & Sequence",
  mathematics: "Library · Mathematics",
  charts: "Library · Charts & Data",
  science: "Library · Science",
  mind_maps: "Library · Mind Maps",
  hierarchies: "Library · Hierarchies",
  relationships: "Library · Relationships",
  comparison_decision: "Library · Comparison & Decision",
  cycles: "Library · Cycles",
};

export interface SmartZeroToolsPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  presentationMode?: "centered" | "bottom-drawer";
  onSelectCanvasTool: (
    tool: DrawingToolType | "diamond" | "line" | "eraser" | "frame",
  ) => void;
  onSelectCognoraAction: (action: string) => void;
  onInsertVisualElement?: (elementType: string) => void;
  onManipulationAction?: (action: string) => void;
  onToggleGrid?: () => void;
  isGridActive?: boolean;
  onToggleTheme?: () => void;
  theme?: "light" | "dark";
  onSave?: () => void;
  onExport?: () => void;
  onImport?: () => void;
  onClearCanvas?: () => void;
  onShowShortcuts?: () => void;
  onFindReplace?: () => void;
}

export type CognoraToolsPaletteProps = SmartZeroToolsPaletteProps;

interface PaletteItem {
  id: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
  shortcut?: string;
  category: string;
  isDanger?: boolean;
  isActive?: boolean;
  draggableElementType?: string;
  onSelect: () => void;
}

export const SmartZeroToolsPalette: React.FC<SmartZeroToolsPaletteProps> = ({
  isOpen,
  onClose,
  presentationMode = "bottom-drawer",
  onSelectCanvasTool,
  onSelectCognoraAction,
  onInsertVisualElement,
  onManipulationAction,
  onToggleGrid,
  isGridActive,
  onToggleTheme,
  theme = "light",
  onSave,
  onExport,
  onImport,
  onClearCanvas,
  onShowShortcuts,
  onFindReplace,
}) => {
  const paletteRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const cardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const selectionSourceRef = useRef<"keyboard" | "mouse">("keyboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeFilter, setActiveFilter] = useState<
    "all" | "library" | "charts_tables" | "math_science" | "manipulation" | "commands"
  >("all");

  // Focus search input on open
  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setSelectedIndex(0);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Click outside and Escape handling
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (
        paletteRef.current &&
        !paletteRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    const doc = paletteRef.current?.ownerDocument || document;
    doc.addEventListener("mousedown", handleClickOutside);
    doc.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener("mousedown", handleClickOutside);
      doc.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Build items catalogue
  const allItems: PaletteItem[] = useMemo(() => {
    return [
      // 1. Smart Zero Intelligence
      {
        id: "visualize",
        label: "Visualize",
        desc: "Construct diagram from concept",
        icon: <IconSparkles size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("visualize"),
      },
      {
        id: "analyze",
        label: "Analyze",
        desc: "Inspect parameters & steps",
        icon: <IconInspect size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("analyze"),
      },
      {
        id: "explain",
        label: "Explain",
        desc: "Step-by-step logic breakdown",
        icon: <IconEye size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("explain"),
      },
      {
        id: "code",
        label: "Code",
        desc: "Interactive algorithm code",
        icon: <IconCode size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("code"),
      },
      {
        id: "practice",
        label: "Practice",
        desc: "Concept comprehension quiz",
        icon: <IconEdit size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("practice"),
      },
      {
        id: "auto_align",
        label: "Auto Align",
        desc: "Rebalance spacing & clean overlaps",
        icon: <IconAutoAlign size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("auto_align"),
      },
      {
        id: "what_changed",
        label: "What Changed",
        desc: "Diff visual states between steps",
        icon: <IconEye size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("what_changed"),
      },
      {
        id: "what_if",
        label: "What If",
        desc: "Modify parameters to observe changes",
        icon: <IconInspect size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("what_if"),
      },
      {
        id: "compare",
        label: "Compare",
        desc: "Contrast algorithms & paradigms",
        icon: <IconGraph size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("compare"),
      },
      {
        id: "summarize",
        label: "Summarize",
        desc: "Key takeaways & complexities",
        icon: <IconBinaryTree size={16} color="#3b82f6" />,
        category: "Smart Zero Intelligence",
        onSelect: () => onSelectCognoraAction("summarize"),
      },

      // 2. Canvas Tools
      {
        id: "selection",
        label: "Select",
        desc: "Move, select, and resize",
        icon: <IconSelect size={16} color="#475569" />,
        shortcut: "V",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("selection"),
      },
      {
        id: "hand",
        label: "Hand / Pan",
        desc: "Pan canvas view",
        icon: <IconHand size={16} color="#475569" />,
        shortcut: "H",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("hand"),
      },
      {
        id: "rectangle",
        label: "Rectangle",
        desc: "Draw box or container",
        icon: <IconRectangle size={16} color="#475569" />,
        shortcut: "R",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("rectangle"),
      },
      {
        id: "diamond",
        label: "Diamond",
        desc: "Draw decision node",
        icon: <IconDiamond size={16} color="#475569" />,
        shortcut: "D",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("diamond"),
      },
      {
        id: "ellipse",
        label: "Ellipse",
        desc: "Draw circle or graph vertex",
        icon: <IconEllipse size={16} color="#475569" />,
        shortcut: "O",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("ellipse"),
      },
      {
        id: "arrow",
        label: "Arrow",
        desc: "Directional connector",
        icon: <IconArrow size={16} color="#475569" />,
        shortcut: "A",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("arrow"),
      },
      {
        id: "line",
        label: "Line",
        desc: "Straight line connection",
        icon: <IconLine size={16} color="#475569" />,
        shortcut: "L",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("line"),
      },
      {
        id: "freedraw",
        label: "Draw / Pen",
        desc: "Freehand sketch",
        icon: <IconDraw size={16} color="#475569" />,
        shortcut: "P",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("freedraw"),
      },
      {
        id: "text",
        label: "Text",
        desc: "Add typography & notes",
        icon: <IconText size={16} color="#475569" />,
        shortcut: "T",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("text"),
      },
      {
        id: "image",
        label: "Insert Image",
        desc: "Upload reference graphic",
        icon: <IconImage size={16} color="#475569" />,
        shortcut: "9",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("image"),
      },
      {
        id: "eraser",
        label: "Eraser",
        desc: "Delete canvas elements",
        icon: <IconEraser size={16} color="#475569" />,
        shortcut: "E",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("eraser"),
      },
      {
        id: "frame",
        label: "Frame",
        desc: "Group elements into viewport",
        icon: <IconFrame size={16} color="#475569" />,
        shortcut: "F",
        category: "Canvas Tools",
        onSelect: () => onSelectCanvasTool("frame"),
      },

      // 3. Canvas Settings
      {
        id: "toggle_grid",
        label: "Toggle Grid",
        desc: isGridActive ? "Turn off dot grid" : "Turn on dot grid",
        icon: <IconGrid size={16} color="#475569" />,
        shortcut: "Ctrl+'",
        isActive: isGridActive,
        category: "Canvas Settings",
        onSelect: () => onToggleGrid?.(),
      },
      {
        id: "toggle_theme",
        label: `Theme: ${theme === "dark" ? "Dark" : "Light"}`,
        desc: "Switch workspace theme",
        icon: <IconTheme size={16} color="#475569" />,
        category: "Canvas Settings",
        onSelect: () => onToggleTheme?.(),
      },
      {
        id: "clear_canvas",
        label: "Clear Canvas",
        desc: "Reset all elements and visual lesson",
        icon: <IconTrash size={16} color="#ef4444" />,
        shortcut: "Reset",
        isDanger: true,
        category: "Canvas Settings",
        onSelect: () => onClearCanvas?.(),
      },

      // 4. Files & Export
      {
        id: "import",
        label: "Open / Import",
        desc: "Load drawing from disk",
        icon: <IconFolder size={16} color="#475569" />,
        shortcut: "Ctrl+O",
        category: "Files & Export",
        onSelect: () => onImport?.(),
      },
      {
        id: "save",
        label: "Save to Disk",
        desc: "Save drawing to local file",
        icon: <IconSave size={16} color="#475569" />,
        shortcut: "Ctrl+S",
        category: "Files & Export",
        onSelect: () => onSave?.(),
      },
      {
        id: "export",
        label: "Export Image",
        desc: "Export canvas as PNG / SVG",
        icon: <IconDownload size={16} color="#475569" />,
        shortcut: "Ctrl+Shift+E",
        category: "Files & Export",
        onSelect: () => onExport?.(),
      },

      // 5. Utilities
      {
        id: "find_replace",
        label: "Find & Replace",
        desc: "Search text within canvas elements",
        icon: <IconSearch size={16} color="#475569" />,
        shortcut: "Ctrl+F",
        category: "Utilities",
        onSelect: () => onFindReplace?.(),
      },
      {
        id: "shortcuts",
        label: "Keyboard Shortcuts",
        desc: "View complete shortcut cheatcheat",
        icon: <IconKeyboard size={16} color="#475569" />,
        shortcut: "?",
        category: "Utilities",
        onSelect: () => onShowShortcuts?.(),
      },

      // 5b. Canvas Manipulation (Phase V)
      { id: "manip_group", label: "Group Selected", desc: "Group selected elements", icon: <IconFrame size={16} color="#2563eb" />, shortcut: "Ctrl+G", category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("group") },
      { id: "manip_ungroup", label: "Ungroup Selected", desc: "Ungroup selected group", icon: <IconFrame size={16} color="#475569" />, shortcut: "Ctrl+Shift+G", category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("ungroup") },
      { id: "manip_dup", label: "Duplicate Selected", desc: "Duplicate selected elements", icon: <IconEdit size={16} color="#2563eb" />, shortcut: "Ctrl+D", category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("duplicate") },
      { id: "manip_lock", label: "Lock Selected", desc: "Prevent accidental movement or edit", icon: <IconInspect size={16} color="#d97706" />, shortcut: "Ctrl+L", category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("lock") },
      { id: "manip_unlock", label: "Unlock Selected", desc: "Unlock selected elements", icon: <IconInspect size={16} color="#059669" />, category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("unlock") },
      { id: "manip_align_left", label: "Align Left", desc: "Align selected elements to left edge", icon: <IconAutoAlign size={16} color="#2563eb" />, category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("align_left") },
      { id: "manip_align_center", label: "Align Center", desc: "Align horizontal centers", icon: <IconAutoAlign size={16} color="#2563eb" />, category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("align_center_x") },
      { id: "manip_dist_h", label: "Distribute Horizontally", desc: "Equalize horizontal spacing", icon: <IconAutoAlign size={16} color="#059669" />, category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("distribute_horizontal") },
      { id: "manip_fwd", label: "Bring Forward", desc: "Move selection one layer up", icon: <IconArrow size={16} color="#334155" />, shortcut: "Ctrl+]", category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("bring_forward") },
      { id: "manip_bwd", label: "Send Backward", desc: "Move selection one layer down", icon: <IconArrow size={16} color="#334155" />, shortcut: "Ctrl+[", category: "Canvas Manipulation", onSelect: () => onManipulationAction?.("send_backward") },

      // 6. Core Visual Elements Library (Shapes, Flowchart, Tables, Containers, Swimlanes, Connectors, Timeline)
      ...VisualElementRegistry.listAll().map((def): PaletteItem => {
        const iconByCat: Record<VisualElementCategory, React.ReactNode> = {
          basic_shapes: <IconRectangle size={16} color="#2563eb" />,
          flowchart: <IconDiamond size={16} color="#d97706" />,
          tables: <IconGrid size={16} color="#0f766e" />,
          containers: <IconFrame size={16} color="#4f46e5" />,
          swimlanes: <IconAutoAlign size={16} color="#0284c7" />,
          connectors: <IconArrow size={16} color="#334155" />,
          timeline: <IconGraph size={16} color="#7c3aed" />,
          mathematics: <IconCode size={16} color="#4f46e5" />,
          charts: <IconGraph size={16} color="#2563eb" />,
          science: <IconSparkles size={16} color="#059669" />,
          mind_maps: <IconBinaryTree size={16} color="#7c3aed" />,
          hierarchies: <IconBinaryTree size={16} color="#0f766e" />,
          relationships: <IconGraph size={16} color="#334155" />,
          comparison_decision: <IconDiamond size={16} color="#d97706" />,
          cycles: <IconAutoAlign size={16} color="#059669" />,
        };
        return {
          id: `lib_${def.type}`,
          label: def.displayName,
          desc: def.description,
          icon: iconByCat[def.category],
          category: ELEMENT_CATEGORY_LABELS[def.category],
          draggableElementType: def.type,
          onSelect: () => onInsertVisualElement?.(def.type),
        };
      }),
    ];
  }, [
    isGridActive,
    theme,
    onSelectCognoraAction,
    onSelectCanvasTool,
    onInsertVisualElement,
    onManipulationAction,
    onToggleGrid,
    onToggleTheme,
    onClearCanvas,
    onImport,
    onSave,
    onExport,
    onFindReplace,
    onShowShortcuts,
  ]);

  // Filter items by category filter & search query
  const filteredItems = useMemo(() => {
    const byCategory = allItems.filter((item) => {
      if (activeFilter === "all") return true;
      if (activeFilter === "library") return item.category.startsWith("Library ·");
      if (activeFilter === "charts_tables") {
        return (
          item.category === "Library · Tables" ||
          item.category === "Library · Charts & Data"
        );
      }
      if (activeFilter === "math_science") {
        return (
          item.category === "Library · Mathematics" ||
          item.category === "Library · Science"
        );
      }
      if (activeFilter === "manipulation") {
        return item.category === "Canvas Manipulation";
      }
      return (
        !item.category.startsWith("Library ·") &&
        item.category !== "Canvas Manipulation"
      );
    });

    if (!searchQuery.trim()) {
      return byCategory;
    }
    const q = searchQuery.toLowerCase().trim();
    return byCategory.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.shortcut && item.shortcut.toLowerCase().includes(q)),
    );
  }, [allItems, searchQuery, activeFilter]);

  // Group filtered items by category
  const groupedCategories = useMemo(() => {
    const map = new Map<string, PaletteItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const activeSelectedIndex =
    filteredItems.length > 0
      ? Math.min(selectedIndex, filteredItems.length - 1)
      : -1;

  // Keep keyboard-selected card scrolled cleanly inside the scrollable body
  useEffect(() => {
    if (!isOpen || activeSelectedIndex < 0 || selectionSourceRef.current !== "keyboard") {
      return;
    }
    const activeItem = filteredItems[activeSelectedIndex];
    if (!activeItem) {
      return;
    }
    const cardEl = cardRefs.current.get(activeItem.id);
    cardEl?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [isOpen, activeSelectedIndex, filteredItems]);

  const handleSelect = (item: PaletteItem) => {
    item.onSelect();
    onClose();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      selectionSourceRef.current = "keyboard";
      setSelectedIndex((prev) =>
        filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      selectionSourceRef.current = "keyboard";
      setSelectedIndex((prev) =>
        filteredItems.length > 0
          ? (prev - 1 + filteredItems.length) % filteredItems.length
          : 0,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeSelectedIndex >= 0 && filteredItems[activeSelectedIndex]) {
        handleSelect(filteredItems[activeSelectedIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  };

  if (!isOpen) {
    return null;
  }

  const isDrawer = presentationMode === "bottom-drawer";

  return (
    <SmartZeroPortal ownerDocument={paletteRef.current?.ownerDocument}>
      <div
        className={`cognora-tools-palette-overlay ${isDrawer ? "cognora-tools-palette-overlay--drawer" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Smart Zero Tools & Capabilities Palette"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        <div
          ref={paletteRef}
          className={`cognora-tools-palette ${isDrawer ? "cognora-tools-palette--drawer" : ""}`}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
        {/* Fixed Header: Search + Filter Tabs */}
        <div className="cognora-tools-palette__header">
          <div className="cognora-tools-palette__search">
            <div className="cognora-tools-palette__search-icon">
              <IconSearch size={18} color="currentColor" />
            </div>
            <input
              ref={searchInputRef}
              type="text"
              className="cognora-tools-palette__input"
              placeholder="Type a tool or command..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              aria-label="Search tools"
            />
            {searchQuery ? (
              <button
                type="button"
                className="cognora-tools-palette__clear-btn"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedIndex(0);
                  searchInputRef.current?.focus();
                }}
                title="Clear search"
                aria-label="Clear search"
              >
                <IconClose size={14} />
              </button>
            ) : (
              <button
                type="button"
                className="cognora-tools-palette__kbd-esc-btn"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onClose();
                }}
                title="Close Tools (Esc)"
                aria-label="Close Tools"
              >
                <kbd className="cognora-tools-palette__kbd-esc">Esc</kbd>
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter library and commands"
            className="cognora-tools-palette__tabs"
          >
            {(
              [
                ["all", "All"],
                ["library", "Visual Library"],
                ["charts_tables", "Charts & Tables"],
                ["math_science", "Math & Science"],
                ["manipulation", "Manipulation"],
                ["commands", "Commands"],
              ] as const
            ).map(([key, label]) => {
              const isTabActive = activeFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  className={`cognora-tools-palette__tab ${isTabActive ? "is-active" : ""}`}
                  onClick={() => {
                    setActiveFilter(key);
                    setSelectedIndex(0);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Palette Scrollable Body */}
        <div className="cognora-tools-palette__body custom-scrollbar">
          {filteredItems.length === 0 ? (
            <div className="cognora-tools-palette__no-results">
              <IconSearch size={24} color="currentColor" />
              <span>
                No tools or commands found for &ldquo;{searchQuery}&rdquo;
              </span>
            </div>
          ) : (
            groupedCategories.map(([category, items]) => (
              <div key={category} className="cognora-tools-palette__section">
                <div className="cognora-tools-palette__category-title">
                  {category}
                </div>
                <div className="cognora-tools-palette__grid">
                  {items.map((item) => {
                    const globalIdx = filteredItems.indexOf(item);
                    const isSelected = globalIdx === activeSelectedIndex;
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          if (el) {
                            cardRefs.current.set(item.id, el);
                          } else {
                            cardRefs.current.delete(item.id);
                          }
                        }}
                        type="button"
                        aria-pressed={item.isActive ? true : undefined}
                        className={`cognora-tools-palette__card ${
                          isSelected ? "selected" : ""
                        } ${item.isDanger ? "danger" : ""} ${
                          item.isActive ? "active" : ""
                        }`}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => {
                          selectionSourceRef.current = "mouse";
                          setSelectedIndex(globalIdx);
                        }}
                        draggable={Boolean(item.draggableElementType)}
                        onDragStart={(e) => {
                          if (item.draggableElementType) {
                            e.dataTransfer.setData(
                              "application/x-smartzero-element",
                              item.draggableElementType,
                            );
                            e.dataTransfer.effectAllowed = "copy";
                          }
                        }}
                      >
                        <div className="cognora-tools-palette__card-icon">
                          {item.icon}
                        </div>
                        <div className="cognora-tools-palette__card-content">
                          <div className="cognora-tools-palette__card-name">
                            <span className="cognora-tools-palette__card-title">
                              {item.label}
                            </span>
                            {item.shortcut && (
                              <kbd className="cognora-tools-palette__card-key">
                                {item.shortcut}
                              </kbd>
                            )}
                          </div>
                          <span className="cognora-tools-palette__card-desc">
                            {item.desc}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Fixed Footer */}
        <div className="cognora-tools-palette__footer">
          <div className="cognora-tools-palette__footer-hints">
            <span className="cognora-tools-palette__footer-hint">
              <kbd className="cognora-tools-palette__kbd">↑</kbd>
              <kbd className="cognora-tools-palette__kbd">↓</kbd>
              <span>navigate</span>
            </span>
            <span className="cognora-tools-palette__footer-hint">
              <kbd className="cognora-tools-palette__kbd">↵</kbd>
              <span>select</span>
            </span>
            <span className="cognora-tools-palette__footer-hint">
              <kbd className="cognora-tools-palette__kbd">esc</kbd>
              <span>close</span>
            </span>
          </div>
          <span className="cognora-tools-palette__footer-count">
            {filteredItems.length}{" "}
            {filteredItems.length === 1 ? "command" : "commands"}
          </span>
        </div>
      </div>
      </div>
    </SmartZeroPortal>
  );
};

export const CognoraToolsPalette = SmartZeroToolsPalette;
export default SmartZeroToolsPalette;
