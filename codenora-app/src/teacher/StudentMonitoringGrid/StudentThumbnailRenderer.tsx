/**
 * SMART ZERO Platform — High-Performance Student Thumbnail Snapshot Renderer (Feature F-23)
 */

import React, { useEffect, useRef, useState } from "react";
import { exportToSvg } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { StudentThumbnailRendererProps } from "./types";
import { IconEdit, IconCanvas } from "../../components/icons/PlatformIcons";

export const StudentThumbnailRenderer: React.FC<StudentThumbnailRendererProps> = ({
  elements,
  width = 240,
  height = 140,
  ownerDocument,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svgHtml, setSvgHtml] = useState<string | null>(null);
  const [hasRenderError, setHasRenderError] = useState(false);

  const doc = containerRef.current?.ownerDocument || ownerDocument || (typeof document !== "undefined" ? document : undefined);
  const win = doc?.defaultView || (typeof window !== "undefined" ? window : undefined);

  useEffect(() => {
    let isCancelled = false;
    const nonDeleted = elements.filter((el) => !el.isDeleted);

    if (nonDeleted.length === 0) {
      setSvgHtml(null);
      setHasRenderError(false);
      return;
    }

    const timer = (win || window).setTimeout(async () => {
      try {
        const svgEl = await exportToSvg({
          elements: nonDeleted as any,
          appState: {
            viewBackgroundColor: "#ffffff",
            exportWithDarkMode: false,
          } as any,
          files: null,
          exportPadding: 10,
        });

        if (isCancelled) return;

        svgEl.setAttribute("width", "100%");
        svgEl.setAttribute("height", "100%");
        svgEl.style.width = "100%";
        svgEl.style.height = "100%";
        svgEl.style.display = "block";

        const serializer = new (win?.XMLSerializer || XMLSerializer)();
        const serialized = serializer.serializeToString(svgEl);

        setSvgHtml(serialized);
        setHasRenderError(false);
      } catch (err) {
        if (!isCancelled) {
          // Graceful fallback for test environments without full SVG canvas support
          setHasRenderError(true);
        }
      }
    }, 200);

    return () => {
      isCancelled = true;
      (win || window).clearTimeout(timer);
    };
  }, [elements, win]);

  const nonDeletedCount = elements.filter((el) => !el.isDeleted).length;

  if (nonDeletedCount === 0) {
    return (
      <div
        ref={containerRef}
        className={`thumbnail-empty-state ${className}`}
        data-testid="thumbnail-empty-state"
        style={{
          width: "100%",
          height: `${height}px`,
          background: "#f8fafc",
          border: "1px dashed #cbd5e1",
          borderRadius: "6px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          color: "#94a3b8",
          fontSize: "12px",
          gap: "4px",
        }}
      >
        <IconEdit size={22} color="#94a3b8" />
        <span>Canvas is empty</span>
      </div>
    );
  }

  if (hasRenderError || !svgHtml) {
    return (
      <div
        ref={containerRef}
        className={`thumbnail-canvas-preview ${className}`}
        data-testid="thumbnail-canvas-preview"
        style={{
          width: "100%",
          height: `${height}px`,
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "6px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          color: "#3b82f6",
          fontSize: "12px",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <IconCanvas size={20} color="#3b82f6" />
        <span style={{ fontWeight: 600 }}>{nonDeletedCount} canvas elements</span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`student-thumbnail-renderer ${className}`}
      data-testid="student-thumbnail-renderer"
      style={{
        width: "100%",
        height: `${height}px`,
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "6px",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
};
