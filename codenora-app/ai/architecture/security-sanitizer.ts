/**
 * SMART ZERO — Model Output Security & Safety Sanitizer
 *
 * Treats all model-generated payloads as untrusted input:
 * - Enforces object nesting depth, array size, and string length limits
 * - Strips dangerous keys (__proto__, constructor, prototype)
 * - Strips unsafe HTML / script tags and dangerous URLs (javascript:, data:text/html, vbscript:)
 * - Prevents arbitrary code execution or privileged operation injection
 */

export const SECURITY_LIMITS = {
  MAX_NESTING_DEPTH: 16,
  MAX_ARRAY_LENGTH: 200,
  MAX_OBJECT_KEYS: 120,
  MAX_STRING_LENGTH: 8000,
  MAX_LABEL_LENGTH: 400,
  MAX_TOTAL_OPERATIONS: 250,
} as const;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const DANGEROUS_URL_REGEX = /^\s*(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i;
const SCRIPT_TAG_REGEX = /<\s*\/?\s*(?:script|iframe|object|embed|style|link|meta|form)[^>]*>/gi;
const EVENT_HANDLER_REGEX = /\bon[a-z]{2,}\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

export interface SanitizationReport {
  safe: boolean;
  warnings: string[];
  violations: string[];
}

export function sanitizeUntrustedString(
  raw: string,
  maxLength: number = SECURITY_LIMITS.MAX_STRING_LENGTH,
): { value: string; stripped: boolean } {
  let stripped = false;
  let cleaned = raw;

  if (SCRIPT_TAG_REGEX.test(cleaned)) {
    cleaned = cleaned.replace(SCRIPT_TAG_REGEX, "");
    stripped = true;
  }
  SCRIPT_TAG_REGEX.lastIndex = 0;

  if (EVENT_HANDLER_REGEX.test(cleaned)) {
    cleaned = cleaned.replace(EVENT_HANDLER_REGEX, "");
    stripped = true;
  }
  EVENT_HANDLER_REGEX.lastIndex = 0;

  if (DANGEROUS_URL_REGEX.test(cleaned)) {
    cleaned = "";
    stripped = true;
  }

  if (cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength);
    stripped = true;
  }

  return { value: cleaned, stripped };
}

export function isSafeUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (DANGEROUS_URL_REGEX.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return true;
  }
  return false;
}

export function sanitizeModelPayload<T = unknown>(
  input: unknown,
  options?: {
    maxDepth?: number;
    maxArrayLength?: number;
    maxObjectKeys?: number;
    maxStringLength?: number;
  },
): { value: T; report: SanitizationReport } {
  const maxDepth = options?.maxDepth ?? SECURITY_LIMITS.MAX_NESTING_DEPTH;
  const maxArray = options?.maxArrayLength ?? SECURITY_LIMITS.MAX_ARRAY_LENGTH;
  const maxKeys = options?.maxObjectKeys ?? SECURITY_LIMITS.MAX_OBJECT_KEYS;
  const maxStr = options?.maxStringLength ?? SECURITY_LIMITS.MAX_STRING_LENGTH;

  const warnings: string[] = [];
  const violations: string[] = [];

  const visit = (node: unknown, depth: number, path: string): unknown => {
    if (depth > maxDepth) {
      violations.push(`Nesting depth exceeded (${maxDepth}) at "${path}".`);
      return null;
    }

    if (node === null || node === undefined) {
      return node;
    }

    if (typeof node === "string") {
      const res = sanitizeUntrustedString(node, maxStr);
      if (res.stripped) {
        warnings.push(`Sanitized string at "${path}".`);
      }
      return res.value;
    }

    if (typeof node === "number") {
      if (!Number.isFinite(node)) {
        warnings.push(`Replaced non-finite number at "${path}".`);
        return 0;
      }
      return node;
    }

    if (typeof node === "boolean") {
      return node;
    }

    if (typeof node === "function" || typeof node === "symbol") {
      violations.push(`Disallowed executable/symbol value at "${path}".`);
      return undefined;
    }

    if (Array.isArray(node)) {
      const limit = Math.min(node.length, maxArray);
      if (node.length > maxArray) {
        warnings.push(`Truncated oversized array (${node.length} > ${maxArray}) at "${path}".`);
      }
      const out: unknown[] = [];
      for (let i = 0; i < limit; i++) {
        out.push(visit(node[i], depth + 1, `${path}[${i}]`));
      }
      return out;
    }

    if (typeof node === "object") {
      const entries = Object.entries(node as Record<string, unknown>);
      const out: Record<string, unknown> = {};
      let count = 0;
      for (const [k, v] of entries) {
        if (DANGEROUS_KEYS.has(k)) {
          violations.push(`Blocked prototype-pollution key "${k}" at "${path}".`);
          continue;
        }
        if (count >= maxKeys) {
          warnings.push(`Truncated object keys beyond ${maxKeys} at "${path}".`);
          break;
        }
        if (k === "url" || k === "href" || k === "src") {
          if (typeof v === "string" && !isSafeUrl(v)) {
            warnings.push(`Blocked unsafe URL at "${path}.${k}".`);
            continue;
          }
        }
        out[k] = visit(v, depth + 1, `${path}.${k}`);
        count++;
      }
      return out;
    }

    return undefined;
  };

  const value = visit(input, 0, "$") as T;
  return {
    value,
    report: {
      safe: violations.length === 0,
      warnings,
      violations,
    },
  };
}
