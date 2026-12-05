/**
 * SMART ZERO Platform — Zero-Dependency History API Client Router
 * Feature F-20: Unified App Shell & Routing
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import type {
  RouterContextValue,
  RouterNavigateOptions,
  RouteParams,
} from "./types";
import { resolveDomOwnership } from "../utils/domOwnership";

export const RouterContext = createContext<RouterContextValue | null>(null);

export interface RouterProps {
  children: React.ReactNode;
  ownerWindow?: Window;
  ownerDocument?: Document;
  initialPath?: string;
}

export const Router: React.FC<RouterProps> = ({
  children,
  ownerWindow,
  ownerDocument,
  initialPath,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { win } = resolveDomOwnership(containerRef.current, ownerDocument, ownerWindow);

  const [currentUrl, setCurrentUrl] = useState<string>(() => {
    if (initialPath) return initialPath;
    if (win?.location) {
      return (
        (win.location.pathname || "/") +
        (win.location.search || "") +
        (win.location.hash || "")
      );
    }
    return "/";
  });

  const parsed = useMemo(() => {
    const [pathAndQuery, hash = ""] = currentUrl.split("#");
    const [pathname, search = ""] = pathAndQuery.split("?");
    return {
      pathname: pathname || "/",
      search: search ? `?${search}` : "",
      hash: hash ? `#${hash}` : "",
      query: new URLSearchParams(search),
    };
  }, [currentUrl]);

  useEffect(() => {
    if (!win || typeof win.addEventListener !== "function") return;

    const handlePopState = () => {
      if (win.location) {
        setCurrentUrl(
          (win.location.pathname || "/") +
            (win.location.search || "") +
            (win.location.hash || ""),
        );
      }
    };

    win.addEventListener("popstate", handlePopState);
    return () => {
      win.removeEventListener("popstate", handlePopState);
    };
  }, [win]);

  const navigate = useCallback(
    (to: string, options?: RouterNavigateOptions) => {
      if (!win || !win.history) {
        setCurrentUrl(to);
        return;
      }

      try {
        if (options?.replace) {
          win.history.replaceState({}, "", to);
        } else {
          win.history.pushState({}, "", to);
        }
      } catch {
        // Fallback if pushState fails in restricted sandbox
      }

      if (win.location) {
        setCurrentUrl(
          (win.location.pathname || "/") +
            (win.location.search || "") +
            (win.location.hash || ""),
        );
      } else {
        setCurrentUrl(to);
      }
    },
    [win],
  );

  const back = useCallback(() => {
    try {
      win?.history?.back();
    } catch {}
  }, [win]);

  const forward = useCallback(() => {
    try {
      win?.history?.forward();
    } catch {}
  }, [win]);

  const contextValue: RouterContextValue = useMemo(
    () => ({
      pathname: parsed.pathname,
      search: parsed.search,
      hash: parsed.hash,
      params: {} as RouteParams,
      query: parsed.query,
      navigate,
      back,
      forward,
    }),
    [parsed, navigate, back, forward],
  );

  return (
    <RouterContext.Provider value={contextValue}>
      <div ref={containerRef} style={{ display: "contents" }}>
        {children}
      </div>
    </RouterContext.Provider>
  );
};
