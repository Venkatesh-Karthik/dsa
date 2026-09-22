/**
 * AI Response Extractor & Structured JSON Recovery Layer
 *
 * Dedicated, robust extractor that isolates learner-facing structured responses
 * from LLM completions across all providers (NVIDIA Nemotron, Featherless, Ollama, etc.).
 *
 * Guarantees:
 * 1. STRICT ISOLATION: Isolates message.content. Treats reasoning_content (<think> / <thought>)
 *    as private internal reasoning and never exposes it to the learner.
 * 2. MARKDOWN & PROSE STRIPPING: Extracts JSON regardless of surrounding conversational
 *    text, code fences (```json ... ``` or ``` ... ```), or whitespace.
 * 3. ADVANCED TRUNCATION REPAIR: Automatically completes unclosed quotes, removes trailing
 *    commas/colons, and balances unclosed brackets ] and braces } in reverse stack order.
 * 4. CANDIDATE SELECTION: Selects the outermost teaching lesson object rather than inner leaf
 *    nodes or sub-actions when multiple JSON structures are present.
 */

/**
 * Strips model reasoning tags like <think>...</think> or <thought>...</thought>
 * from text so internal thought chains are never confused with JSON payloads.
 */
export function stripReasoningTags(text: string): string {
  if (!text) {
    return "";
  }
  let cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<thought>[\s\S]*?<\/thought>/gi, "")
    .replace(/<reflection>[\s\S]*?<\/reflection>/gi, "");

  // If text has an unclosed leading reasoning tag, strip the unclosed block
  if (/^<(think|thought|reflection)\b/i.test(cleaned.trim())) {
    cleaned = cleaned.replace(/^<(think|thought|reflection)\b[\s\S]*$/gi, "");
  }

  return cleaned;
}

/**
 * Deterministically repairs minor JSON syntax quirks:
 * 1. Strips wrapping markdown code fences
 * 2. Removes trailing commas before closing braces/brackets
 * 3. Trims surrounding whitespace
 */
export function deterministicJsonRepair(raw: string): string {
  let cleaned = raw.trim();
  // Strip code fences if wrapping the payload
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  // Remove trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");
  return cleaned;
}

/**
 * Safely parses a JSON string, handling nested code fences if present.
 */
export function safeParseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (jsonMatch && jsonMatch[1]) {
      return JSON.parse(jsonMatch[1].trim());
    }
    const genericFence = text.match(/```\s*([\s\S]*?)\s*```/i);
    if (genericFence && genericFence[1]) {
      return JSON.parse(genericFence[1].trim());
    }
    throw new Error("Failed to parse JSON string");
  }
}

/**
 * Recovers valid JSON from model responses truncated by token limits.
 * Closes unescaped quotes, dangling keys, and unclosed arrays/objects in reverse stack order.
 */
export function closeTruncatedJson(raw: string): string {
  let str = raw.trim();
  if (!str.startsWith("{") && !str.startsWith("[")) {
    const firstBrace = str.indexOf("{");
    const firstBracket = str.indexOf("[");
    const firstStart =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
        ? firstBrace
        : Math.min(firstBrace, firstBracket);
    if (firstStart === -1) {
      return str;
    }
    str = str.slice(firstStart);
  }

  // 1. Check if string ends inside an unclosed quoted literal
  let inString = false;
  let escape = false;
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
  }

  if (inString) {
    str = str.replace(/\\+$/, "");
    str += '"';
  }

  // 2. Clean dangling trailing delimiters
  str = str.replace(/,\s*$/, "");
  str = str.replace(/:\s*$/, ': ""');
  str = str.replace(/"[^"]*"\s*:\s*$/, "");
  str = str.replace(/,\s*$/, "");

  // 3. Scan open braces/brackets stack
  const finalStack: string[] = [];
  inString = false;
  escape = false;
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (char === "{" || char === "[") {
        finalStack.push(char === "{" ? "}" : "]");
      } else if (char === "}" || char === "]") {
        if (
          finalStack.length > 0 &&
          finalStack[finalStack.length - 1] === char
        ) {
          finalStack.pop();
        }
      }
    }
  }

  // 4. Close all unclosed containers in reverse order
  while (finalStack.length > 0) {
    str += finalStack.pop();
  }

  return str;
}

/**
 * Tests whether a candidate parsed object represents a root teaching lesson/plan,
 * and rejects inner leaf nodes, entity fragments, or individual visual actions.
 */
export function isRootTeachingCandidate(candidate: unknown): boolean {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return false;
  }
  const p = candidate as Record<string, unknown>;

  // Reject inner visual action items (e.g. { type: "create_node", id: "n1", ... })
  if (
    typeof p.type === "string" &&
    (p.type.startsWith("create_") ||
      p.type === "highlight" ||
      p.type === "delete" ||
      p.type === "move" ||
      p.type === "resize" ||
      p.type === "annotate_pointer") &&
    Boolean(p.id) &&
    !p.visualLesson &&
    !p.intent &&
    !p.steps &&
    !p.transformations
  ) {
    return false;
  }

  // Reject isolated entity nodes (e.g. { id: "node-30", value: 30 })
  if (
    Boolean(p.id) &&
    (p.value !== undefined ||
      p.left !== undefined ||
      p.right !== undefined ||
      p.children !== undefined ||
      p.next !== undefined ||
      p.prev !== undefined) &&
    !p.visualLesson &&
    !p.intent &&
    !p.topic &&
    !p.steps &&
    !p.transformations
  ) {
    return false;
  }

  // A root teaching response MUST contain canonical intent, visualLesson, or multi-step teaching fields
  return Boolean(
    p.intent ||
      p.visualLesson ||
      p.visual_lesson ||
      (p.topic &&
        (p.initialScene ||
          p.transformations ||
          p.steps ||
          p.visual_actions ||
          p.scenes)) ||
      (Array.isArray(p.steps) && p.steps.length > 0) ||
      (Array.isArray(p.transformations) && p.transformations.length > 0) ||
      (Array.isArray(p.visual_actions) && p.visual_actions.length > 0) ||
      (typeof p.message === "string" &&
        (p.visualLesson || p.steps || p.transformations || p.visual_actions)),
  );
}

/**
 * Extracts a complete, balanced JSON object ({ ... }) from text.
 * Safely handles string escapes, quotes containing braces, and nested structures.
 */
export function extractBalancedJson(text: string): unknown | null {
  let firstValidFallback: unknown | null = null;

  for (let start = 0; start < text.length; start++) {
    if (text[start] !== "{") {
      continue;
    }

    let depth = 0;
    let inString = false;
    let escape = false;

    for (let i = start; i < text.length; i++) {
      const char = text[i];

      if (escape) {
        escape = false;
        continue;
      }

      if (char === "\\") {
        escape = true;
        continue;
      }

      if (char === '"') {
        inString = !inString;
        continue;
      }

      if (!inString) {
        if (char === "{") {
          depth++;
        } else if (char === "}") {
          depth--;
          if (depth === 0) {
            const candidate = text.slice(start, i + 1).trim();
            const tryParse = (raw: string): unknown | null => {
              try {
                return safeParseJson(raw);
              } catch {
                try {
                  return safeParseJson(deterministicJsonRepair(raw));
                } catch {
                  return null;
                }
              }
            };

            const parsed = tryParse(candidate);
            if (
              parsed &&
              typeof parsed === "object" &&
              !Array.isArray(parsed)
            ) {
              if (isRootTeachingCandidate(parsed)) {
                return parsed;
              }

              const p = parsed as Record<string, unknown>;
              const isInnerVisualAction =
                typeof p.type === "string" &&
                (p.type.startsWith("create_") ||
                  p.type === "highlight" ||
                  p.type === "delete" ||
                  p.type === "move" ||
                  p.type === "resize" ||
                  p.type === "annotate_pointer") &&
                Boolean(p.id);

              const isDataElement =
                Boolean(
                  p.id &&
                    (p.value !== undefined ||
                      p.left !== undefined ||
                      p.right !== undefined ||
                      p.children !== undefined),
                ) &&
                !p.type &&
                !p.topic &&
                !p.visualLesson;

              if (
                !isInnerVisualAction &&
                !isDataElement &&
                !firstValidFallback
              ) {
                firstValidFallback = parsed;
              }
            }
          }
        }
      }
    }
  }

  return firstValidFallback;
}

/**
 * Primary Extraction Function:
 * Extracts valid structured JSON from any raw model response.
 *
 * Pipeline:
 * 1. Strip reasoning tags (<think>...)
 * 2. Try direct JSON parse
 * 3. Try deterministic repair parse
 * 4. Try markdown code block extraction
 * 5. Try truncated JSON closing recovery
 * 6. Try balanced brace scanner
 */
export function extractJsonFromText(rawText: string): unknown | null {
  if (!rawText || typeof rawText !== "string") {
    return null;
  }

  const cleaned = stripReasoningTags(rawText).trim();
  if (!cleaned) {
    return null;
  }

  let firstParsedFallback: unknown | null = null;

  // 1. Direct JSON check
  try {
    const parsed = safeParseJson(cleaned);
    if (parsed && typeof parsed === "object") {
      if (isRootTeachingCandidate(parsed)) {
        return parsed;
      }
      if (!firstParsedFallback) firstParsedFallback = parsed;
    }
  } catch {
    // Continue
  }

  // 2. Direct parse after deterministic repair
  try {
    const repaired = deterministicJsonRepair(cleaned);
    const parsed = safeParseJson(repaired);
    if (parsed && typeof parsed === "object") {
      if (isRootTeachingCandidate(parsed)) {
        return parsed;
      }
      if (!firstParsedFallback) firstParsedFallback = parsed;
    }
  } catch {
    // Continue
  }

  // 3. Markdown code block extraction (scan all fences, prefer root teaching candidate)
  const codeFences = [...cleaned.matchAll(/```(?:json)?\s*([\s\S]*?)\s*```/gi)];
  for (const match of codeFences) {
    if (match && match[1]) {
      const fenceContent = match[1].trim();
      let fenceParsed: unknown = null;
      try {
        fenceParsed = safeParseJson(fenceContent);
      } catch {
        try {
          fenceParsed = safeParseJson(deterministicJsonRepair(fenceContent));
        } catch {
          // Continue
        }
      }
      if (fenceParsed && typeof fenceParsed === "object") {
        if (isRootTeachingCandidate(fenceParsed)) {
          return fenceParsed;
        }
        if (!firstParsedFallback) firstParsedFallback = fenceParsed;
      }
    }
  }

  // 3b. Prose-preamble skip: model output reasoning text before the JSON object.
  // Scan forward to find the first '{' that opens a root teaching plan.
  if (!cleaned.startsWith("{")) {
    const firstBrace = cleaned.indexOf("{");
    if (firstBrace > 0) {
      const fromBrace = cleaned.slice(firstBrace);
      try {
        const parsed = safeParseJson(fromBrace);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          if (isRootTeachingCandidate(parsed)) {
            return parsed;
          }
          if (!firstParsedFallback) firstParsedFallback = parsed;
        }
      } catch {
        // Try repair and truncation closure
        try {
          const repaired = deterministicJsonRepair(fromBrace);
          const parsed = safeParseJson(repaired);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            if (isRootTeachingCandidate(parsed)) {
              return parsed;
            }
            if (!firstParsedFallback) firstParsedFallback = parsed;
          }
        } catch {
          // Continue to truncation repair below
        }
        try {
          const closed = closeTruncatedJson(fromBrace);
          const parsed = safeParseJson(deterministicJsonRepair(closed));
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            if (isRootTeachingCandidate(parsed)) {
              return parsed;
            }
            if (!firstParsedFallback) firstParsedFallback = parsed;
          }
        } catch {
          // Continue
        }
      }
    }
  }

  // 4. Attempt truncated JSON closing repair for outer lesson object
  if (
    cleaned.includes("intent") ||
    cleaned.includes("visualLesson") ||
    cleaned.includes("topic") ||
    cleaned.includes("initialScene") ||
    cleaned.includes("transformations") ||
    cleaned.includes("steps")
  ) {
    try {
      const closed = closeTruncatedJson(cleaned);
      const parsed = safeParseJson(deterministicJsonRepair(closed));
      if (parsed && typeof parsed === "object") {
        if (isRootTeachingCandidate(parsed)) {
          return parsed;
        }
        if (!firstParsedFallback) firstParsedFallback = parsed;
      }
    } catch {
      // Continue
    }
  }

  // 5. Robust balanced brace extraction (safely filters out entity fragments)
  const balancedResult = extractBalancedJson(cleaned);
  if (balancedResult !== null) {
    return balancedResult;
  }

  // If firstParsedFallback is not an isolated entity fragment, return it as last resort
  if (firstParsedFallback && typeof firstParsedFallback === "object") {
    const p = firstParsedFallback as Record<string, unknown>;
    const isIsolatedEntity =
      Boolean(p.id) &&
      (p.value !== undefined || p.left !== undefined || p.right !== undefined) &&
      !p.visualLesson &&
      !p.intent &&
      !p.topic;
    if (!isIsolatedEntity) {
      return firstParsedFallback;
    }
  }

  return null;
}

export function isolateMessageContent(message?: unknown): string {
  if (!message) {
    return "";
  }
  if (typeof message === "string") {
    return stripReasoningTags(message);
  }
  if (typeof message === "object" && message !== null) {
    const msg = message as Record<string, unknown>;
    if (typeof msg.content === "string") {
      return stripReasoningTags(msg.content);
    }
    if (Array.isArray(msg.content)) {
      const combined = msg.content
        .map((part) => {
          if (typeof part === "string") {
            return part;
          }
          if (
            part &&
            typeof part === "object" &&
            "text" in part &&
            typeof (part as any).text === "string"
          ) {
            return (part as any).text;
          }
          return "";
        })
        .join("");
      return stripReasoningTags(combined);
    }
  }
  return "";
}
