/**
 * SMART ZERO Platform — Unified API URL Resolver
 *
 * Resolves API paths against an explicit base URL, browser origin, or environment fallback.
 * Ensures valid URLs across:
 * 1. Browser runtime (Vite dev server, production)
 * 2. Vitest / jsdom environments (where window.location is defined)
 * 3. Node.js test runners & SSR (where undici fetch requires an absolute URL with scheme)
 */

export function resolveApiUrl(path: string, baseUrl = ""): string {
  // Normalize path to always start with exactly one leading slash
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  // Priority 1: Explicit baseUrl provided by caller (trimmed of trailing slashes)
  if (baseUrl) {
    return `${baseUrl.replace(/\/+$/, "")}${cleanPath}`;
  }

  // Priority 2: Browser or jsdom environment with active window.location.origin
  if (
    typeof window !== "undefined" &&
    window.location?.origin &&
    window.location.origin !== "null"
  ) {
    return `${window.location.origin}${cleanPath}`;
  }

  // Priority 3: Node environment fallback (prevents undici fetch ERR_INVALID_URL)
  if (typeof process !== "undefined" && process.env) {
    const envBase =
      process.env.API_BASE_URL ||
      process.env.VITE_API_URL ||
      "http://localhost:3000";
    return `${envBase.replace(/\/+$/, "")}${cleanPath}`;
  }

  // Fallback (e.g. non-standard environments)
  return cleanPath;
}

export const resolveUrl = resolveApiUrl;
