/**
 * SMART ZERO Platform — useRouter Hook
 */

import { useContext } from "react";
import { RouterContext } from "./Router";
import type { RouterContextValue } from "./types";

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    return {
      pathname: typeof window !== "undefined" ? window.location?.pathname || "/" : "/",
      search: typeof window !== "undefined" ? window.location?.search || "" : "",
      hash: typeof window !== "undefined" ? window.location?.hash || "" : "",
      params: {},
      query: new URLSearchParams(
        typeof window !== "undefined" ? window.location?.search || "" : "",
      ),
      navigate: (to: string) => {
        if (typeof window !== "undefined" && window.location) {
          try {
            window.history?.pushState?.({}, "", to);
          } catch {}
        }
      },
      back: () => {
        try {
          window.history?.back?.();
        } catch {}
      },
      forward: () => {
        try {
          window.history?.forward?.();
        } catch {}
      },
    };
  }
  return ctx;
}
