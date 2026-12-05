/**
 * SMART ZERO — Layer 4 Deterministic Correctness Verifier & Solvers
 *
 * Independently calculates and verifies algorithmic and mathematical results
 * rather than trusting LLM arithmetic or final answers.
 *
 * Covers:
 * - Sorting (Merge Sort, Bubble/Selection/Insertion/Quick Sort)
 * - Binary Search
 * - AVL Trees (heights, balance factors |BF| <= 1, BST ordering)
 * - Dijkstra's Shortest Path
 * - Banker's Algorithm (Need = Max - Allocation, Work, Safe Sequence)
 * - Safe arithmetic expression evaluation (no eval / no code execution)
 */

export interface DeterministicVerificationResult {
  verified: boolean;
  domain: string;
  checks: Array<{
    name: string;
    passed: boolean;
    expected?: unknown;
    actual?: unknown;
    detail?: string;
  }>;
  errors: string[];
}

export function verifySortingResult(
  initialValues: number[],
  finalValues: number[],
  algorithmName: string = "Merge Sort",
): DeterministicVerificationResult {
  const expected = [...initialValues].sort((a, b) => a - b);
  const sameLength = expected.length === finalValues.length;
  const sameMultiset =
    sameLength &&
    [...finalValues].sort((a, b) => a - b).every((v, idx) => v === expected[idx]);
  const isSorted = finalValues.every(
    (v, idx) => idx === 0 || finalValues[idx - 1] <= v,
  );
  const exactMatch =
    sameLength && finalValues.every((v, idx) => v === expected[idx]);

  const checks = [
    {
      name: `${algorithmName}: Multiset preservation`,
      passed: sameMultiset,
      expected,
      actual: finalValues,
    },
    {
      name: `${algorithmName}: Non-decreasing order`,
      passed: isSorted,
      expected,
      actual: finalValues,
    },
  ];
  const errors: string[] = [];
  if (!sameMultiset) {
    errors.push(
      `${algorithmName} output [${finalValues.join(", ")}] does not preserve input elements [${initialValues.join(", ")}].`,
    );
  }
  if (!isSorted || !exactMatch) {
    errors.push(
      `${algorithmName} output [${finalValues.join(", ")}] does not match expected sorted array [${expected.join(", ")}].`,
    );
  }

  return {
    verified: errors.length === 0,
    domain: "sorting",
    checks,
    errors,
  };
}

export function computeBinarySearchTrace(
  sortedArray: number[],
  target: number,
): { foundIndex: number; steps: Array<{ low: number; mid: number; high: number; midVal: number }> } {
  let low = 0;
  let high = sortedArray.length - 1;
  const steps: Array<{ low: number; mid: number; high: number; midVal: number }> = [];
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midVal = sortedArray[mid];
    steps.push({ low, mid, high, midVal });
    if (midVal === target) {
      return { foundIndex: mid, steps };
    }
    if (midVal < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return { foundIndex: -1, steps };
}

export interface AvlCheckNode {
  id: string;
  value: number;
  left?: string;
  right?: string;
  balanceFactor?: number;
}

export function verifyAvlTreeInvariants(
  nodes: AvlCheckNode[],
  rootId: string,
): DeterministicVerificationResult {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const errors: string[] = [];
  const checks: DeterministicVerificationResult["checks"] = [];

  if (!byId.has(rootId)) {
    return {
      verified: false,
      domain: "avl_tree",
      checks: [{ name: "Root exists", passed: false }],
      errors: [`AVL root "${rootId}" does not exist in nodes.`],
    };
  }

  const visited = new Set<string>();
  const inorder: number[] = [];
  let balanced = true;
  let bfAccurate = true;

  const measure = (id: string | undefined): number => {
    if (!id) return 0;
    if (visited.has(id)) {
      errors.push(`Cycle detected at tree node "${id}".`);
      return 0;
    }
    const node = byId.get(id);
    if (!node) {
      errors.push(`Dangling child reference "${id}".`);
      return 0;
    }
    visited.add(id);

    const lh = measure(node.left);
    inorder.push(node.value);
    const rh = measure(node.right);

    const actualBf = lh - rh;
    if (Math.abs(actualBf) > 1) {
      balanced = false;
      errors.push(`AVL balance violation at node ${node.value}: BF=${actualBf}.`);
    }
    if (
      typeof node.balanceFactor === "number" &&
      node.balanceFactor !== actualBf
    ) {
      bfAccurate = false;
      errors.push(
        `Incorrect balance factor on node ${node.value}: reported ${node.balanceFactor}, actual ${actualBf}.`,
      );
    }

    return 1 + Math.max(lh, rh);
  };

  measure(rootId);

  const isBst = inorder.every((v, i) => i === 0 || inorder[i - 1] < v);
  if (!isBst) {
    errors.push(`BST ordering violated: inorder=[${inorder.join(", ")}].`);
  }

  checks.push(
    { name: "AVL balance (|BF| <= 1)", passed: balanced },
    { name: "BST strict inorder ordering", passed: isBst, actual: inorder },
    { name: "Balance factor annotations accurate", passed: bfAccurate },
  );

  return {
    verified: errors.length === 0,
    domain: "avl_tree",
    checks,
    errors,
  };
}

export function computeDijkstraShortestPaths(
  vertices: string[],
  edges: Array<{ from: string; to: string; weight: number; directed?: boolean }>,
  source: string,
): { distances: Record<string, number>; predecessors: Record<string, string | null> } {
  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  const visited = new Set<string>();

  for (const v of vertices) {
    dist[v] = v === source ? 0 : Infinity;
    prev[v] = null;
  }

  const adj = new Map<string, Array<{ to: string; weight: number }>>();
  for (const v of vertices) adj.set(v, []);
  for (const e of edges) {
    adj.get(e.from)?.push({ to: e.to, weight: e.weight });
    if (!e.directed) {
      adj.get(e.to)?.push({ to: e.from, weight: e.weight });
    }
  }

  while (visited.size < vertices.length) {
    let u: string | null = null;
    let best = Infinity;
    for (const v of vertices) {
      if (!visited.has(v) && dist[v] < best) {
        best = dist[v];
        u = v;
      }
    }
    if (u === null) break;
    visited.add(u);

    for (const edge of adj.get(u) || []) {
      if (visited.has(edge.to)) continue;
      const alt = dist[u] + edge.weight;
      if (alt < dist[edge.to]) {
        dist[edge.to] = alt;
        prev[edge.to] = u;
      }
    }
  }

  return { distances: dist, predecessors: prev };
}

export interface BankersInput {
  processes: string[];
  resources: string[];
  allocation: number[][];
  max: number[][];
  available: number[];
}

export interface BankersSolution {
  need: number[][];
  isSafe: boolean;
  safeSequence: string[];
  steps: Array<{
    step: number;
    process: string;
    needRow: number[];
    workBefore: number[];
    workAfter: number[];
    canExecute: boolean;
  }>;
}

export function solveBankersAlgorithm(input: BankersInput): BankersSolution {
  const n = input.processes.length;
  const m = input.resources.length;
  const need: number[][] = [];

  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < m; j++) {
      row.push((input.max[i]?.[j] ?? 0) - (input.allocation[i]?.[j] ?? 0));
    }
    need.push(row);
  }

  const work = [...input.available];
  const finish = new Array<boolean>(n).fill(false);
  const safeSequence: string[] = [];
  const steps: BankersSolution["steps"] = [];

  let progressed = true;
  let stepCount = 0;
  while (safeSequence.length < n && progressed) {
    progressed = false;
    for (let i = 0; i < n; i++) {
      if (finish[i]) continue;
      const canExecute = need[i].every((val, j) => val <= work[j]);
      if (canExecute) {
        stepCount++;
        const workBefore = [...work];
        for (let j = 0; j < m; j++) {
          work[j] += input.allocation[i][j];
        }
        const workAfter = [...work];
        finish[i] = true;
        safeSequence.push(input.processes[i]);
        steps.push({
          step: stepCount,
          process: input.processes[i],
          needRow: [...need[i]],
          workBefore,
          workAfter,
          canExecute: true,
        });
        progressed = true;
      }
    }
  }

  return {
    need,
    isSafe: safeSequence.length === n,
    safeSequence,
    steps,
  };
}

export function verifyBankersResult(
  input: BankersInput,
  reportedSafeSequence: string[],
  reportedNeed?: number[][],
): DeterministicVerificationResult {
  const solved = solveBankersAlgorithm(input);
  const errors: string[] = [];
  const checks: DeterministicVerificationResult["checks"] = [];

  if (reportedNeed) {
    const needMatches =
      reportedNeed.length === solved.need.length &&
      reportedNeed.every((row, i) =>
        row.length === solved.need[i].length &&
        row.every((v, j) => v === solved.need[i][j]),
      );
    checks.push({
      name: "Need Matrix = Max - Allocation",
      passed: needMatches,
      expected: solved.need,
      actual: reportedNeed,
    });
    if (!needMatches) {
      errors.push("Reported Need matrix does not equal Max - Allocation.");
    }
  }

  // Verify the reported sequence itself is a valid safe execution order
  let sequenceValid =
    reportedSafeSequence.length === input.processes.length &&
    new Set(reportedSafeSequence).size === input.processes.length;
  if (sequenceValid) {
    const simWork = [...input.available];
    for (const procName of reportedSafeSequence) {
      const idx = input.processes.indexOf(procName);
      if (idx === -1 || !solved.need[idx].every((v, j) => v <= simWork[j])) {
        sequenceValid = false;
        break;
      }
      for (let j = 0; j < simWork.length; j++) {
        simWork[j] += input.allocation[idx][j];
      }
    }
  }

  checks.push({
    name: "Valid Safe Sequence",
    passed: solved.isSafe ? sequenceValid : reportedSafeSequence.length === 0,
    expected: solved.safeSequence,
    actual: reportedSafeSequence,
  });
  if (solved.isSafe && !sequenceValid) {
    errors.push(
      `Reported safe sequence [${reportedSafeSequence.join(", ")}] is invalid; expected a valid sequence like [${solved.safeSequence.join(", ")}].`,
    );
  }

  return {
    verified: errors.length === 0,
    domain: "bankers_algorithm",
    checks,
    errors,
  };
}

/**
 * Safe recursive-descent arithmetic evaluator (+, -, *, /, %, ^, parentheses).
 * Never uses eval() or new Function().
 */
export function evaluateSafeArithmetic(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, "");
  if (!cleaned || !/^[0-9+\-*/%^().]+$/.test(cleaned)) {
    return null;
  }

  let pos = 0;
  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  const parseExpr = (): number => {
    let val = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = consume();
      const rhs = parseTerm();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = consume();
      const rhs = parsePower();
      if ((op === "/" || op === "%") && rhs === 0) {
        throw new Error("Division by zero");
      }
      val = op === "*" ? val * rhs : op === "/" ? val / rhs : val % rhs;
    }
    return val;
  };

  const parsePower = (): number => {
    let val = parseFactor();
    if (peek() === "^") {
      consume();
      const exp = parsePower();
      val = Math.pow(val, exp);
    }
    return val;
  };

  const parseFactor = (): number => {
    if (peek() === "-") {
      consume();
      return -parseFactor();
    }
    if (peek() === "+") {
      consume();
      return parseFactor();
    }
    if (peek() === "(") {
      consume();
      const val = parseExpr();
      if (consume() !== ")") throw new Error("Mismatched parenthesis");
      return val;
    }
    const start = pos;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) {
      pos++;
    }
    if (start === pos) throw new Error("Unexpected token");
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error("Invalid number");
    return num;
  };

  try {
    const result = parseExpr();
    if (pos !== cleaned.length || !Number.isFinite(result)) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}
