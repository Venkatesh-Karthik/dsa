/**
 * SMART ZERO Platform — Route Pattern Matcher
 */

import type { RouteMatch, RouteParams } from "./types";

export function matchPath(
  pattern: string,
  pathname: string,
  options: { exact?: boolean } = {},
): RouteMatch {
  if (pattern === "*") {
    return { matched: true, params: {} };
  }

  // Normalize leading/trailing slashes
  const cleanPattern = pattern.trim();
  const cleanPath = pathname.trim() || "/";

  if (cleanPattern === cleanPath) {
    return { matched: true, params: {} };
  }

  const isWildcardPrefix = cleanPattern.endsWith("/*");
  const basePattern = isWildcardPrefix
    ? cleanPattern.slice(0, -2)
    : cleanPattern;

  const patternSegments = basePattern.split("/").filter(Boolean);
  const pathSegments = cleanPath.split("/").filter(Boolean);

  const exact = options.exact !== undefined ? options.exact : !isWildcardPrefix;

  if (exact) {
    if (patternSegments.length !== pathSegments.length) {
      return { matched: false, params: {} };
    }
  } else {
    if (pathSegments.length < patternSegments.length) {
      return { matched: false, params: {} };
    }
  }

  const params: RouteParams = {};

  for (let i = 0; i < patternSegments.length; i++) {
    const pSeg = patternSegments[i];
    const pathSeg = pathSegments[i];

    if (pSeg.startsWith(":")) {
      const paramName = pSeg.slice(1);
      params[paramName] = decodeURIComponent(pathSeg);
    } else if (pSeg !== pathSeg) {
      return { matched: false, params: {} };
    }
  }

  return { matched: true, params };
}
