/**
 * Cognora User Intent Normalizer
 *
 * Extracts and normalizes user intent into an authoritative, structured representation:
 * domain, concept, variant, operation, initialValues, requestedOperations, mode,
 * visualRequirement, codeRequirement.
 *
 * This intent object travels through the entire pipeline and is strictly enforced
 * by the Teaching Plan Integrity Gate.
 */

export interface SemanticOperationRequest {
  type: string;
  value?: any;
  target?: any;
  index?: number;
  source?: any;
  weight?: number;
  [key: string]: any;
}

export interface NormalizedUserIntent {
  domain: "dsa" | "systems" | "math" | "architecture" | "general";
  concept: string;
  variant: string;
  operation: string;
  initialValues: any[];
  operations: SemanticOperationRequest[];
  mode: "step_by_step" | "overview";
  visualRequirement?: string;
  codeRequirement?: string;
  rawPrompt: string;
}

/**
 * Parses raw user prompts into an authoritative NormalizedUserIntent
 */
export function normalizeUserIntent(rawPrompt: string): NormalizedUserIntent {
  let prompt = rawPrompt.trim();

  // Strip prepended system or conversational context prefixes to isolate the genuine user question
  const questionMatch = prompt.match(
    /(?:Learner Question|Student Question|User Question|Question):\s*([\s\S]+)$/i,
  );
  if (questionMatch && questionMatch[1].trim()) {
    prompt = questionMatch[1].trim();
  } else if (prompt.includes("[COGNORA_CONTEXT]")) {
    const afterContext = prompt.split("[COGNORA_CONTEXT]").pop() || prompt;
    const cleaned = afterContext
      .replace(
        /^[\s\S]*?(?:Concept:[^\n]*\n|Active Step:[^\n]*\n|Timeline Position:[^\n]*\n)+/i,
        "",
      )
      .trim();
    if (cleaned) {
      prompt = cleaned;
    }
  }

  const lower = prompt.toLowerCase();

  // 1. Determine Mode
  const isStepByStep =
    /\b(step\s*by\s*step|each\s+step|progression|stepwise|walkthrough|trace)\b/i.test(
      lower,
    ) || !/\b(overview|high\s*level|summary|briefly)\b/i.test(lower);
  const mode = isStepByStep ? "step_by_step" : "overview";

  // 2. Extract Concept & Variant
  let domain: NormalizedUserIntent["domain"] = "dsa";
  let concept = "general";
  let variant = "standard";

  // Binary Search Tree (BST)
  if (/\b(bst|binary\s*search\s*tree)\b/i.test(lower)) {
    concept = "bst";
    variant = "bst";
  }
  // AVL Tree
  else if (/\b(avl|avl\s*tree|self[- ]balancing\s*tree)\b/i.test(lower)) {
    concept = "avl_tree";
    variant = "avl";
  }
  // Binary Search on array (prioritized before generic list checks, but not tree)
  else if (/\b(binary\s*search)\b/i.test(lower) && !/\b(tree|bst)\b/i.test(lower)) {
    concept = "binary_search";
    variant = "sorted_array";
  }
  // Linear Search
  else if (/\b(linear\s*search|sequential\s*search)\b/i.test(lower)) {
    concept = "linear_search";
    variant = "array";
  }
  // Dijkstra's Algorithm
  else if (/\b(dijkstra|dijkstra'?s)\b/i.test(lower)) {
    concept = "dijkstra";
    variant = "weighted_graph";
  }
  // Bellman-Ford Algorithm
  else if (/\b(bellman[- ]ford)\b/i.test(lower)) {
    concept = "bellman_ford";
    variant = "directed_weighted_graph";
  }
  // Heap / Priority Queue
  else if (/\b(min[- ]heap)\b/i.test(lower)) {
    concept = "heap";
    variant = "min_heap";
  } else if (/\b(max[- ]heap)\b/i.test(lower)) {
    concept = "heap";
    variant = "max_heap";
  } else if (/\b(heap|priority\s*queue)\b/i.test(lower)) {
    concept = "heap";
    variant = "min_heap";
  }
  // Doubly Linked List vs Singly Linked List
  else if (/\b(doubly|double)\s*(linked\s*list|list)\b/i.test(lower)) {
    concept = "doubly_linked_list";
    variant = "doubly";
  } else if (/\b(singly|single)\s*(linked\s*list|list)\b/i.test(lower)) {
    concept = "linked_list";
    variant = "singly";
  } else if (/\b(linked\s*list|list\s+node)\b/i.test(lower)) {
    concept = "linked_list";
    variant = "singly";
  }
  // BFS
  else if (
    /\b(bfs|breadth[- ]first\s*search|level[- ]order)\b/i.test(lower) &&
    !/\bdfs\b/i.test(lower)
  ) {
    concept = "bfs";
    variant = "graph";
  }
  // DFS
  else if (/\b(dfs|depth[- ]first\s*search)\b/i.test(lower)) {
    concept = "dfs";
    variant = "graph";
  }
  // Tree Traversals
  else if (
    /\b(in[- ]order|pre[- ]order|post[- ]order|tree\s*traversal)\b/i.test(lower)
  ) {
    concept = "tree_traversal";
    if (/\bin[- ]order\b/i.test(lower)) variant = "inorder";
    else if (/\bpre[- ]order\b/i.test(lower)) variant = "preorder";
    else if (/\bpost[- ]order\b/i.test(lower)) variant = "postorder";
    else variant = "inorder";
  }
  // Sorting algorithms
  else if (/\b(quick\s*sort)\b/i.test(lower)) {
    concept = "quick_sort";
    variant = "array";
  } else if (/\b(merge\s*sort)\b/i.test(lower)) {
    concept = "merge_sort";
    variant = "array";
  } else if (/\b(bubble\s*sort)\b/i.test(lower)) {
    concept = "bubble_sort";
    variant = "array";
  } else if (/\b(selection\s*sort)\b/i.test(lower)) {
    concept = "selection_sort";
    variant = "array";
  } else if (/\b(insertion\s*sort)\b/i.test(lower)) {
    concept = "insertion_sort";
    variant = "array";
  }
  // Stack
  else if (/\b(stack|lifo)\b/i.test(lower)) {
    concept = "stack";
    variant = "stack";
  }
  // Queue
  else if (/\b(queue|fifo)\b/i.test(lower)) {
    concept = "queue";
    variant = "queue";
  }
  // Array Operations
  else if (/\b(array|dynamic\s*array|vector)\b/i.test(lower)) {
    concept = "array";
    variant = "array";
  }
  // AI / Machine Learning (check BEFORE networking so "neural network" never routes to tcp_handshake)
  else if (
    /\b(neural\s*network|deep\s*learning|perceptr|backpropagat|convolutional|transformer|machine\s*learning|feedforward)\b/i.test(
      lower,
    )
  ) {
    domain = "general";
    concept = "neural_network";
    variant = "layered_dag";
  }
  // Non-DSA systems / networking protocols (never bare "network")
  else if (
    /\b(tcp|handshake|three[\s-]way|syn[\s/-]*ack|http\s*request|dns\s*resolution|protocol)\b/i.test(
      lower,
    )
  ) {
    domain = "systems";
    concept = "tcp_handshake";
    variant = "protocol";
  } else if (/\b(banker['’]?s?\s*algorithm|deadlock\s*avoidance|safe\s*sequence)\b/i.test(lower)) {
    domain = "systems";
    concept = "bankers_algorithm";
    variant = "os_table";
  } else if (/\b(acid|database|transaction|rollback)\b/i.test(lower)) {
    domain = "systems";
    concept = "acid_transaction";
    variant = "database";
  } else {
    domain = "general";
    concept = lower.replace(/[^a-z0-9_-]+/g, "_").slice(0, 30);
    variant = "standard";
  }

  // 3. Extract Primary Operation
  let operation = "explain";
  if (/\b(delete|deletion|removing|remove|eliminate|elimination|pop|dequeue)\b/i.test(lower)) {
    operation = "delete";
  } else if (/\b(insert|insertion|inserting|add|adding|push|enqueue)\b/i.test(lower)) {
    operation = "insert";
  } else if (/\b(search|searching|find|finding|lookup)\b/i.test(lower)) {
    operation = "search";
  } else if (/\b(sort|sorting)\b/i.test(lower)) {
    operation = "sort";
  } else if (/\b(reverse|reversing)\b/i.test(lower)) {
    operation = "reverse";
  } else if (/\b(rotate|rotation)\b/i.test(lower)) {
    operation = "rotate";
  } else if (/\b(traverse|traversal|traversing)\b/i.test(lower)) {
    operation = "traverse";
  }

  // 4. Extract Initial Values (Arrays, Linked Lists, Numbers)
  const initialValues: any[] = [];

  // Match arrows: 10 -> 20 -> 30 -> 40 -> 50 or 10 → 20 → 30
  const arrowMatch = prompt.match(
    /(?:start\s+with\s+)?([0-9a-zA-Z_]+(?:\s*(?:->|→)\s*[0-9a-zA-Z_]+)+)/i,
  );
  if (arrowMatch && arrowMatch[1]) {
    const rawNodes = arrowMatch[1].split(/\s*(?:->|→)\s*/);
    for (const n of rawNodes) {
      const parsedNum = Number(n);
      initialValues.push(isNaN(parsedNum) ? n.trim() : parsedNum);
    }
  }

  // Match bracketed array: [2, 5, 8, 12, 17, 23, 31, 42]
  if (initialValues.length === 0) {
    const arrayMatch = prompt.match(/\[([0-9\s,.-]+)\]/);
    if (arrayMatch && arrayMatch[1]) {
      const parts = arrayMatch[1].split(/[\s,]+/);
      for (const p of parts) {
        const trimmed = p.trim();
        if (trimmed) {
          const num = Number(trimmed);
          if (!isNaN(num)) {
            initialValues.push(num);
          }
        }
      }
    }
  }

  // Match comma-separated sequence after insert/add/for: "Insert 30, 20, 10" or "insertion for 30, 20, 10"
  if (initialValues.length === 0) {
    const insertSeqMatch = prompt.match(
      /(?:insert|insertion|add|values|elements|numbers|array|with|of|for)\s+([0-9]+(?:\s*,\s*[0-9]+)+)/i,
    );
    if (insertSeqMatch && insertSeqMatch[1]) {
      const parts = insertSeqMatch[1].split(/[\s,]+/);
      for (const p of parts) {
        const num = Number(p.trim());
        if (!isNaN(num)) {
          initialValues.push(num);
        }
      }
    }
  }

  // 5. Extract Discrete Sequence of Requested Operations
  const requestedOperations: SemanticOperationRequest[] = [];

  // Match discrete deletions: "Delete 20 and then delete 30" or "elimination of 20 and 30"
  const deleteMatches = Array.from(
    prompt.matchAll(
      /\b(?:delete|deletion|remove|eliminate|elimination)(?:\s+of)?\s+([0-9a-zA-Z_-]+)(?:\s*(?:and|,)\s*([0-9a-zA-Z_-]+))?/gi,
    ),
  );
  const IGNORED_OP_TARGETS = new Set([
    "works", "work", "in", "from", "step", "steps", "pointers", "pointer",
    "the", "a", "an", "on", "of", "and", "then", "how", "operation",
    "operations", "node", "nodes", "element", "elements", "item", "items",
    "process", "mechanism", "logic", "code", "rule", "rules", "each", "all",
  ]);

  if (deleteMatches.length > 0) {
    for (const m of deleteMatches) {
      if (m[1]) {
        const raw1 = m[1].trim();
        if (!IGNORED_OP_TARGETS.has(raw1.toLowerCase())) {
          const val1 = isNaN(Number(raw1)) ? raw1 : Number(raw1);
          if (!requestedOperations.some((op) => op.value === val1)) {
            requestedOperations.push({ type: "delete", value: val1, target: String(val1) });
          }
        }
      }
      if (m[2]) {
        const raw2 = m[2].trim();
        if (!IGNORED_OP_TARGETS.has(raw2.toLowerCase())) {
          const val2 = isNaN(Number(raw2)) ? raw2 : Number(raw2);
          if (!requestedOperations.some((op) => op.value === val2)) {
            requestedOperations.push({ type: "delete", value: val2, target: String(val2) });
          }
        }
      }
    }
  }

  // Match discrete insertions: "Insert 25 into..." or "Insert 30, 20, 10"
  if (operation === "insert" && requestedOperations.length === 0) {
    const singleInsertMatch = prompt.match(
      /\b(?:insert(?:ing)?|add(?:ing)?)\s+(?:node\s+)?([0-9a-zA-Z_-]+)/i,
    );
    if (
      singleInsertMatch &&
      !IGNORED_OP_TARGETS.has(singleInsertMatch[1].toLowerCase())
    ) {
      const val = isNaN(Number(singleInsertMatch[1]))
        ? singleInsertMatch[1]
        : Number(singleInsertMatch[1]);
      requestedOperations.push({ type: "insert", value: val });
    } else if (initialValues.length > 0) {
      for (const val of initialValues) {
        requestedOperations.push({ type: "insert", value: val });
      }
    }
  }

  // Match discrete sorting passes if sorting concept without explicit sub-operations
  if (
    operation === "sort" &&
    requestedOperations.length === 0 &&
    initialValues.length > 1
  ) {
    const n = initialValues.length;
    const stepCount = Math.min(10, Math.max(6, n - 1));
    for (let i = 0; i < stepCount; i++) {
      const idxA = i % (n - 1);
      const idxB = idxA + 1;
      requestedOperations.push({
        type: "compare",
        first: idxA,
        second: idxB,
        value: initialValues[idxA],
        target: `arr-${idxA}`,
      } as any);
    }
  }

  // Match target search: "searching for 23", "search for 23", "find 23", "target 23"
  const searchMatch =
    prompt.match(/\b(?:searching\s+for|search\s+for|find|target)\s+([0-9a-zA-Z_-]+)/i) ||
    prompt.match(/\bsearching\s+([0-9a-zA-Z_-]+)/i);
  if (searchMatch) {
    const val = isNaN(Number(searchMatch[1])) ? searchMatch[1] : Number(searchMatch[1]);
    requestedOperations.push({ type: "search", value: val, target: String(val) });
  }

  // 6. Visual & Code Requirements
  let visualRequirement: string | undefined;
  if (/\b(pointer\s*changes?|next\s*pointers?|prev\s*pointers?)\b/i.test(lower)) {
    visualRequirement = "pointer_changes";
  } else if (/\b(rotation|balance\s*factors?)\b/i.test(lower)) {
    visualRequirement = "rotation_details";
  }

  let codeRequirement: string | undefined;
  if (/\b(code|implementation|pseudocode)\b/i.test(lower)) {
    codeRequirement = "current_step";
  }

  return {
    domain,
    concept,
    variant,
    operation,
    initialValues,
    operations: requestedOperations,
    mode,
    visualRequirement,
    codeRequirement,
    rawPrompt: prompt,
  };
}
