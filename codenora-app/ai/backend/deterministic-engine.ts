/**
 * SMART ZERO Deterministic Algorithm Simulation Engine
 *
 * Executes supported data structures & algorithms programmatically with 100%
 * mathematical accuracy, exact state transitions, balance factors, rotations,
 * comparisons, swaps, and pointer tracking — eliminating LLM calculation errors
 * and generation timeouts for algorithmic visualizations.
 *
 * Supported deterministic algorithms:
 * - AVL Tree (insertions, heights, balance factors, LL/RR/LR/RL rotations with before/after states)
 * - Bubble Sort (pass-by-pass comparisons, swaps, pointers, settled elements)
 * - Selection Sort (min scan, swaps, sorted prefix)
 * - Insertion Sort (key selection, shifts, insertion)
 * - Binary Search (LOW, MID, HIGH pointers, half elimination, target match)
 * - Binary Search Tree (BST insertions)
 * - Linked List, Stack, Queue
 */

import { normalizeUserIntent } from "../intelligence/user-intent-normalizer";
import { validateTeachingResponse } from "./dsl-validator";
import { compileAndValidateVisualLesson } from "../transformation-timeline";
import {
  solveBankersAlgorithm,
  verifyBankersResult,
  verifySortingResult,
  type BankersInput,
} from "../architecture/deterministic-verifier";
import type { TeachingRequest, TeachingResponse } from "../teaching-contract";

function extractNumbersFromPrompt(prompt: string): number[] {
  const matches = prompt.match(/-?\d+/g);
  if (!matches) return [];
  const allNums = matches.map((n) => parseInt(n, 10));

  // Skip leading count prefix like "13 insertions: 50, 25, ..." or "20 nodes: 40, 20, ..."
  const hasCountPrefix =
    /\b\d+\s+(?:insertions?|nodes?|elements?|keys?|values?|numbers?|items?)\b(?:\s*[:,-]|\s+of|\s+with)?/i.test(
      prompt,
    ) && allNums.length > 2;

  return hasCountPrefix ? allNums.slice(1) : allNums;
}

function isPurelyConceptualQuestion(prompt: string): boolean {
  const lower = prompt.trim().toLowerCase();
  // Questions like "what is the time complexity of..." or "compare X and Y" without simulation request
  return (
    /^(?:what is the difference between|who invented|define\b|why is .+ faster than)/i.test(
      lower,
    ) && !/\b(visual|step|insert|sort|search|trace|simulate|demonstrate|show)\b/i.test(lower)
  );
}

export class DeterministicAlgorithmEngine {
  /**
   * Attempts to execute a TeachingRequest deterministically if it maps to a
   * supported algorithm simulation. Returns null if the request should be
   * handled by the LLM provider (e.g. open-ended conceptual, systems, coding).
   */
  public static tryExecute(request: TeachingRequest): TeachingResponse | null {
    const prompt = (request.prompt || "").trim();
    if (!prompt || isPurelyConceptualQuestion(prompt)) {
      return null;
    }

    // Do not hijack contextual follow-up questions on an existing diagram
    if (
      request.context?.intent === "follow_up" ||
      (request.context?.selectedElementsContext &&
        request.context.selectedElementsContext.length > 0)
    ) {
      return null;
    }

    const intent = normalizeUserIntent(prompt);
    const lower = prompt.toLowerCase();

    // 1. AVL Tree (explicit "AVL" or balance-factor + rotation tree prompts)
    if (
      intent.concept === "avl_tree" ||
      /\bavl\b/i.test(lower) ||
      (/\bbalance\s*factors?\b/i.test(lower) && /\brotation/i.test(lower))
    ) {
      // Only handle insertions/rotations/explanation deterministically; custom delete/other ops fall back cleanly if needed
      const extracted = extractNumbersFromPrompt(prompt);
      const uniqueValues = Array.from(new Set(extracted));
      const values =
        uniqueValues.length >= 2
          ? uniqueValues
          : [30, 20, 10, 25, 40, 50, 5];
      return this.validateAndReturn(this.simulateAvlTree(values), request);
    }

    // 2. Bubble Sort
    // 2. Merge Sort (explicit divide-and-conquer trace + multiset verification)
    if (intent.concept === "merge_sort" || /\bmerge\s*sort\b/i.test(lower)) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [38, 27, 43, 3, 9, 82, 10];
      return this.validateAndReturn(this.simulateMergeSort(values), request);
    }

    // 2b. Bubble Sort
    if (intent.concept === "bubble_sort" || /\bbubble\s*sort\b/i.test(lower)) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [5, 3, 8, 4, 2];
      return this.validateAndReturn(this.simulateBubbleSort(values), request);
    }

    // 3. Selection Sort
    if (
      intent.concept === "selection_sort" ||
      /\bselection\s*sort\b/i.test(lower)
    ) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [64, 25, 12, 22, 11];
      return this.validateAndReturn(
        this.simulateSelectionSort(values),
        request,
      );
    }

    // 4. Insertion Sort
    if (
      intent.concept === "insertion_sort" ||
      /\binsertion\s*sort\b/i.test(lower)
    ) {
      const nums = extractNumbersFromPrompt(prompt);
      const values = nums.length >= 2 ? nums.slice(0, 12) : [12, 11, 13, 5, 6];
      return this.validateAndReturn(
        this.simulateInsertionSort(values),
        request,
      );
    }

    // 5. Binary Search Tree (BST) — MUST run before linear Binary Search so "Binary Search Tree" is never hijacked
    if (
      intent.concept === "bst" ||
      /\bbinary\s*search\s*tree\b|\bbst\b/i.test(lower)
    ) {
      const searchMatch = prompt.match(
        /(?:search|find|lookup)\s*(?:for\s*)?(-?\d+)/i,
      );
      const searchTarget = searchMatch ? parseInt(searchMatch[1], 10) : undefined;
      // Extract insertion values before any trailing "search for X" clause so search target isn't inserted extra
      const insertClause = searchMatch
        ? prompt.slice(0, searchMatch.index ?? prompt.length)
        : prompt;
      const nums = extractNumbersFromPrompt(insertClause);
      const uniqueValues = Array.from(
        new Set(nums.length > 0 ? nums : extractNumbersFromPrompt(prompt)),
      );
      const values =
        uniqueValues.length >= 2 ? uniqueValues.slice(0, 20) : [50, 30, 70, 20, 40, 60, 80];
      return this.validateAndReturn(this.simulateBst(values, searchTarget), request);
    }

    // 6. Linear Binary Search on sorted arrays (strictly excluding trees/BST)
    if (
      (intent.concept === "binary_search" || /\bbinary\s*search\b/i.test(lower)) &&
      !/\b(?:binary\s*search\s*tree|bst|tree)\b/i.test(lower)
    ) {
      const nums = extractNumbersFromPrompt(prompt);
      let arrayValues = [10, 20, 30, 40, 50, 60, 70];
      let target = 60;
      const targetMatch = prompt.match(
        /(?:target|find|search(?:\s+for)?|key)\s*(?:=|is|:)?\s*(-?\d+)/i,
      );
      if (targetMatch) {
        target = parseInt(targetMatch[1], 10);
      }
      if (nums.length >= 3) {
        // Filter out target if it was appended at the end after array
        const bracketMatch = prompt.match(/\[([^\]]+)\]/);
        if (bracketMatch) {
          const bracketNums = bracketMatch[1]
            .split(/[,\s]+/)
            .map((s) => parseInt(s, 10))
            .filter((n) => !Number.isNaN(n));
          if (bracketNums.length >= 2) {
            arrayValues = [...bracketNums].sort((a, b) => a - b);
          }
        } else {
          arrayValues = [...nums].sort((a, b) => a - b);
          if (!targetMatch) {
            target = arrayValues[Math.floor((arrayValues.length * 3) / 4)];
          }
        }
      }
      return this.validateAndReturn(
        this.simulateBinarySearch(arrayValues, target),
        request,
      );
    }

    // 7. Dijkstra's Shortest Path
    if (intent.concept === "dijkstra" || /\bdijkstra\b/i.test(lower)) {
      return this.validateAndReturn(this.simulateDijkstra(prompt), request);
    }

    // 8. Breadth-First Search (BFS)
    if (intent.concept === "bfs" || /\b(?:breadth[\s-]first\s*search|bfs)\b/i.test(lower)) {
      return this.validateAndReturn(this.simulateBfs(prompt), request);
    }

    // 9. Tower of Hanoi
    if (/\btower\s+of\s+hanoi\b|\bhanoi\b/i.test(lower)) {
      const diskMatch = prompt.match(/\b(\d+)\s*disks?\b|\bn\s*=\s*(\d+)\b/i);
      const rawN = diskMatch
        ? parseInt(diskMatch[1] || diskMatch[2], 10)
        : 4;
      const diskCount = Math.max(2, Math.min(6, Number.isNaN(rawN) ? 4 : rawN));
      return this.validateAndReturn(
        this.simulateTowerOfHanoi(diskCount),
        request,
      );
    }

    // 10. Banker's Algorithm (Deadlock Avoidance)
    if (
      intent.concept === "bankers_algorithm" ||
      /\b(banker['’]?s?\s*algorithm|deadlock\s*avoidance|safe\s*sequence)\b/i.test(lower)
    ) {
      return this.validateAndReturn(
        this.simulateBankersAlgorithm(prompt),
        request,
      );
    }

    // 11. TCP Three-Way Handshake (only when focused on handshake, defer broader congestion control prose to planner/LLM)
    if (
      !/\b(congestion\s+control|sliding\s+window|flow\s+control|aimd)\b/i.test(lower) &&
      (intent.concept === "tcp_handshake" ||
        /\b(tcp|three[\s-]way\s*handshake|syn[\s/-]*ack)\b/i.test(lower))
    ) {
      return this.validateAndReturn(
        this.simulateTcpHandshake(prompt),
        request,
      );
    }

    return null;
  }

  private static validateAndReturn(
    response: TeachingResponse,
    request: TeachingRequest,
  ): TeachingResponse | null {
    if (request.generationId) {
      response.generationId = request.generationId;
    }

    const dslCheck = validateTeachingResponse(response);
    if (!dslCheck.valid || !dslCheck.data) {
      console.warn(
        `[COGNORA][DETERMINISTIC][VALIDATION_WARN] ${dslCheck.errors.join("; ")}`,
      );
      return null;
    }

    if (dslCheck.data.visualLesson) {
      const { validation } = compileAndValidateVisualLesson(
        dslCheck.data.visualLesson,
      );
      if (!validation.valid) {
        console.warn(
          `[COGNORA][DETERMINISTIC][TIMELINE_WARN] ${validation.errors.join("; ")}`,
        );
        return null;
      }
    }

    return dslCheck.data;
  }

  // ==========================================================================
  // 1. AVL Tree Simulator (Exact Heights, Balance Factors, Before/After Rotations)
  // ==========================================================================
  private static simulateAvlTree(values: number[]): TeachingResponse {
    interface AvlNode {
      val: number;
      height: number;
      left: AvlNode | null;
      right: AvlNode | null;
    }

    const getHeight = (n: AvlNode | null): number => (n ? n.height : 0);
    const getBalance = (n: AvlNode | null): number =>
      n ? getHeight(n.left) - getHeight(n.right) : 0;
    const updateHeight = (n: AvlNode): void => {
      n.height = 1 + Math.max(getHeight(n.left), getHeight(n.right));
    };

    const cloneTree = (n: AvlNode | null): AvlNode | null => {
      if (!n) return null;
      return {
        val: n.val,
        height: n.height,
        left: cloneTree(n.left),
        right: cloneTree(n.right),
      };
    };

    const rotateRight = (y: AvlNode): AvlNode => {
      const x = y.left!;
      const t2 = x.right;
      x.right = y;
      y.left = t2;
      updateHeight(y);
      updateHeight(x);
      return x;
    };

    const rotateLeft = (x: AvlNode): AvlNode => {
      const y = x.right!;
      const t2 = y.left;
      y.left = x;
      x.right = t2;
      updateHeight(x);
      updateHeight(y);
      return y;
    };

    const toTreeAction = (
      treeRoot: AvlNode | null,
      highlights: Record<number, "primary" | "warning" | "danger" | "success"> = {},
    ) => {
      if (!treeRoot) return [];
      const nodes: Array<{
        id: string;
        value: number;
        label: string;
        left?: string;
        right?: string;
        highlight?: "primary" | "warning" | "danger" | "success";
      }> = [];

      const visit = (node: AvlNode | null) => {
        if (!node) return;
        const bf = getBalance(node);
        nodes.push({
          id: `n${node.val}`,
          value: node.val,
          label: `${node.val} (bf:${bf >= 0 ? `+${bf}` : bf})`,
          left: node.left ? `n${node.left.val}` : undefined,
          right: node.right ? `n${node.right.val}` : undefined,
          highlight: highlights[node.val],
        });
        visit(node.left);
        visit(node.right);
      };
      visit(treeRoot);

      return [
        {
          type: "create_tree" as const,
          id: "avl-tree",
          root: `n${treeRoot.val}`,
          nodes,
        },
      ];
    };

    // Standard BST insert without rotation (used to capture exact pre-rotation imbalanced state!)
    const bstInsertOnly = (
      node: AvlNode | null,
      val: number,
    ): AvlNode => {
      if (!node) return { val, height: 1, left: null, right: null };
      if (val < node.val) node.left = bstInsertOnly(node.left, val);
      else if (val > node.val) node.right = bstInsertOnly(node.right, val);
      updateHeight(node);
      return node;
    };

    interface RotationEvent {
      caseType: "LL" | "RR" | "LR" | "RL";
      imbalancedVal: number;
      pivotVal: number;
      imbalancedBf: number;
      description: string;
    }

    const avlInsert = (
      node: AvlNode | null,
      val: number,
      events: RotationEvent[],
    ): AvlNode => {
      if (!node) return { val, height: 1, left: null, right: null };
      if (val < node.val) node.left = avlInsert(node.left, val, events);
      else if (val > node.val) node.right = avlInsert(node.right, val, events);
      else return node;

      updateHeight(node);
      const bf = getBalance(node);

      if (bf > 1 && node.left && val < node.left.val) {
        events.push({
          caseType: "LL",
          imbalancedVal: node.val,
          pivotVal: node.left.val,
          imbalancedBf: bf,
          description: `Left-Left (LL) imbalance at ${node.val} (BF=+${bf}). Right rotation around ${node.val} promotes ${node.left.val}.`,
        });
        return rotateRight(node);
      }
      if (bf < -1 && node.right && val > node.right.val) {
        events.push({
          caseType: "RR",
          imbalancedVal: node.val,
          pivotVal: node.right.val,
          imbalancedBf: bf,
          description: `Right-Right (RR) imbalance at ${node.val} (BF=${bf}). Left rotation around ${node.val} promotes ${node.right.val}.`,
        });
        return rotateLeft(node);
      }
      if (bf > 1 && node.left && val > node.left.val) {
        const pivotVal = node.left.right ? node.left.right.val : node.left.val;
        events.push({
          caseType: "LR",
          imbalancedVal: node.val,
          pivotVal,
          imbalancedBf: bf,
          description: `Left-Right (LR) imbalance at ${node.val} (BF=+${bf}). Left-rotate ${node.left.val}, then right-rotate ${node.val} to promote ${pivotVal}.`,
        });
        node.left = rotateLeft(node.left);
        return rotateRight(node);
      }
      if (bf < -1 && node.right && val < node.right.val) {
        const pivotVal = node.right.left ? node.right.left.val : node.right.val;
        events.push({
          caseType: "RL",
          imbalancedVal: node.val,
          pivotVal,
          imbalancedBf: bf,
          description: `Right-Left (RL) imbalance at ${node.val} (BF=${bf}). Right-rotate ${node.right.val}, then left-rotate ${node.val} to promote ${pivotVal}.`,
        });
        node.right = rotateRight(node.right);
        return rotateLeft(node);
      }
      return node;
    };

    let root: AvlNode | null = null;
    let initialScene: any[] = [];
    const transformations: any[] = [];
    const explanationSteps: string[] = [];
    let rotationCount = 0;

    for (let idx = 0; idx < values.length; idx++) {
      const val = values[idx];
      const preRotationTree = bstInsertOnly(cloneTree(root), val);
      const events: RotationEvent[] = [];
      const postRotationTree = avlInsert(root, val, events);
      root = postRotationTree;

      if (idx === 0) {
        initialScene = toTreeAction(root, { [val]: "primary" });
        const stepMsg = `Insert root ${val}. Height=1, BF=0.`;
        explanationSteps.push(stepMsg);
        continue;
      }

      if (events.length === 0) {
        const rootBf = getBalance(root);
        const h = getHeight(root);
        const msg = `Insert ${val} into BST position. All nodes remain balanced (|BF| <= 1). Tree height=${h}, Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf}.`;
        explanationSteps.push(msg);
        transformations.push({
          id: `avl-insert-${idx}`,
          title: `Insert ${val} (Balanced)`,
          explanation: msg,
          calculations: `Step ${idx + 1}/${values.length} | Height=${h} | Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf}`,
          operations: toTreeAction(root, { [val]: "primary" }),
        });
      } else {
        rotationCount += events.length;
        const ev = events[0];
        // 1. Pre-rotation imbalanced state
        const preHighlights: Record<number, "primary" | "warning" | "danger" | "success"> = {
          [val]: "primary",
          [ev.imbalancedVal]: "danger",
          [ev.pivotVal]: "warning",
        };
        const preMsg = `Insert ${val} -> Imbalance detected! ${ev.description}`;
        transformations.push({
          id: `avl-imbalance-${idx}`,
          title: `Insert ${val} — ${ev.caseType} Imbalance`,
          explanation: preMsg,
          calculations: `Before Rotation: Node ${ev.imbalancedVal} has BF=${ev.imbalancedBf >= 0 ? `+${ev.imbalancedBf}` : ev.imbalancedBf}`,
          operations: toTreeAction(preRotationTree, preHighlights),
        });

        // 2. Post-rotation balanced state
        const rootBf = getBalance(root);
        const h = getHeight(root);
        const postHighlights: Record<number, "primary" | "warning" | "danger" | "success"> = {
          [ev.pivotVal]: "success",
          [ev.imbalancedVal]: "warning",
        };
        const postMsg = `After ${ev.caseType} rotation: ${ev.pivotVal} is promoted and AVL balance is restored (Height=${h}, Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf}).`;
        explanationSteps.push(`${preMsg} ${postMsg}`);
        transformations.push({
          id: `avl-rotated-${idx}`,
          title: `Rebalance via ${ev.caseType} Rotation`,
          explanation: postMsg,
          calculations: `After Rotation: Height=${h} | Root BF=${rootBf >= 0 ? `+${rootBf}` : rootBf} | Total Rotations=${rotationCount}`,
          operations: toTreeAction(root, postHighlights),
        });
      }
    }

    const finalRoot = root as AvlNode | null;
    const finalHighlights: Record<number, "primary" | "warning" | "danger" | "success"> = {};
    if (finalRoot) finalHighlights[finalRoot.val] = "success";

    transformations.push({
      id: "avl-complete",
      title: "Final Balanced AVL Tree & Complexity",
      explanation: `All ${values.length} keys [${values.join(", ")}] inserted with ${rotationCount} rotation(s). Every node satisfies |BF| <= 1. Time Complexity: O(log n) per insertion, O(n log n) total. Space Complexity: O(n).`,
      calculations: `Nodes=${values.length} | Height=${getHeight(finalRoot)} | Rotations=${rotationCount} | Time: O(n log n), Space: O(n)`,
      operations: toTreeAction(finalRoot, finalHighlights),
    });

    return {
      topic: `AVL Tree (${values.length} Insertions)`,
      message: `Executed ${values.length} AVL tree insertions [${values.join(", ")}] with exact balance factors and ${rotationCount} rotation(s). Final height is ${getHeight(finalRoot)}.`,
      visual_actions: initialScene,
      visualLesson: {
        id: `avl-deterministic-${Date.now()}`,
        title: `AVL Tree (${values.length} Insertions)`,
        concept: "avl_tree",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: explanationSteps,
    };
  }

  // ==========================================================================
  // 2. Bubble Sort Simulator
  // ==========================================================================
  private static simulateBubbleSort(initialValues: number[]): TeachingResponse {
    const working = [...initialValues];
    const n = working.length;
    const buildArray = (
      arr: number[],
      highlights: Record<number, "warning" | "accent" | "found"> = {},
    ) => ({
      type: "create_array" as const,
      id: "arr",
      label: "Bubble Sort Array",
      elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
    });

    const initialScene: any[] = [
      buildArray(working),
      {
        type: "annotate_pointer",
        id: "ptr-j",
        target: "arr-0",
        label: "j=0",
        placement: "above",
        color: "warning",
      },
      {
        type: "annotate_pointer",
        id: "ptr-j1",
        target: "arr-1",
        label: "j+1=1",
        placement: "below",
        color: "accent",
      },
    ];

    const transformations: any[] = [];
    let step = 1;
    let comparisons = 0;
    let swaps = 0;
    const settled = new Set<number>();

    for (let pass = 0; pass < n - 1; pass++) {
      let swappedInPass = false;
      for (let j = 0; j < n - 1 - pass; j++) {
        comparisons++;
        const a = working[j];
        const b = working[j + 1];
        const shouldSwap = a > b;

        const cmpHighlights: Record<number, "warning" | "accent" | "found"> = {};
        settled.forEach((idx) => {
          cmpHighlights[idx] = "found";
        });
        cmpHighlights[j] = "warning";
        cmpHighlights[j + 1] = "warning";

        transformations.push({
          id: `bs-cmp-${step++}`,
          title: `Pass ${pass + 1}: Compare arr[${j}]=${a} & arr[${j + 1}]=${b}`,
          explanation: shouldSwap
            ? `Compare arr[${j}] (${a}) and arr[${j + 1}] (${b}). Since ${a} > ${b}, swap them.`
            : `Compare arr[${j}] (${a}) and arr[${j + 1}] (${b}). Since ${a} <= ${b}, keep order.`,
          calculations: `Pass ${pass + 1} | Comparisons: ${comparisons} | Swaps: ${swaps}`,
          operations: [
            buildArray([...working], cmpHighlights),
            { type: "annotate_pointer", id: "ptr-j", target: `arr-${j}`, label: `j=${j}`, placement: "above", color: "warning" },
            { type: "annotate_pointer", id: "ptr-j1", target: `arr-${j + 1}`, label: `j+1=${j + 1}`, placement: "below", color: "accent" },
          ],
        });

        if (shouldSwap) {
          working[j] = b;
          working[j + 1] = a;
          swaps++;
          swappedInPass = true;

          const swapHighlights: Record<number, "warning" | "accent" | "found"> = {};
          settled.forEach((idx) => {
            swapHighlights[idx] = "found";
          });
          swapHighlights[j] = "accent";
          swapHighlights[j + 1] = "accent";

          transformations.push({
            id: `bs-swp-${step++}`,
            title: `Pass ${pass + 1}: Swap ${a} and ${b}`,
            explanation: `Swapped index ${j} and ${j + 1}. Array is now [${working.join(", ")}].`,
            calculations: `Pass ${pass + 1} | Comparisons: ${comparisons} | Swaps: ${swaps}`,
            operations: [
              buildArray([...working], swapHighlights),
              { type: "annotate_pointer", id: "ptr-j", target: `arr-${j}`, label: `j=${j}`, placement: "above", color: "accent" },
              { type: "annotate_pointer", id: "ptr-j1", target: `arr-${j + 1}`, label: `j+1=${j + 1}`, placement: "below", color: "accent" },
            ],
          });
        }
      }
      settled.add(n - 1 - pass);
      if (!swappedInPass) break;
    }

    const doneHighlights: Record<number, "warning" | "accent" | "found"> = {};
    for (let k = 0; k < n; k++) doneHighlights[k] = "found";

    transformations.push({
      id: `bs-done-${step}`,
      title: "Sorted Array Complete",
      explanation: `Bubble Sort finished! Sorted array: [${working.join(", ")}]. Time Complexity: O(n²) worst/avg, O(n) best; Space Complexity: O(1).`,
      calculations: `Sorted [${working.join(", ")}] | Comparisons: ${comparisons} | Swaps: ${swaps} | Time: O(n²), Space: O(1)`,
      operations: [buildArray([...working], doneHighlights)],
    });

    return {
      topic: "Bubble Sort",
      message: `Bubble Sort sorted [${initialValues.join(", ")}] into [${working.join(", ")}] in ${comparisons} comparisons and ${swaps} swaps.`,
      visual_actions: initialScene,
      visualLesson: {
        id: `bubble-deterministic-${Date.now()}`,
        title: "Bubble Sort",
        concept: "bubble_sort",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: [
        `Start with [${initialValues.join(", ")}].`,
        `Perform ${comparisons} adjacent comparisons and ${swaps} swaps.`,
        `Final sorted array: [${working.join(", ")}].`,
      ],
    };
  }

  // ==========================================================================
  // 3. Selection Sort Simulator
  // ==========================================================================
  private static simulateSelectionSort(initialValues: number[]): TeachingResponse {
    const working = [...initialValues];
    const n = working.length;
    const buildArray = (
      arr: number[],
      highlights: Record<number, "warning" | "accent" | "found"> = {},
    ) => ({
      type: "create_array" as const,
      id: "arr",
      label: "Selection Sort Array",
      elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
    });

    const initialScene: any[] = [buildArray(working)];
    const transformations: any[] = [];
    let comparisons = 0;
    let swaps = 0;

    for (let i = 0; i < n - 1; i++) {
      let minIdx = i;
      for (let j = i + 1; j < n; j++) {
        comparisons++;
        if (working[j] < working[minIdx]) minIdx = j;
      }
      const highlights: Record<number, "warning" | "accent" | "found"> = {};
      for (let k = 0; k < i; k++) highlights[k] = "found";
      highlights[i] = "warning";
      highlights[minIdx] = "accent";

      if (minIdx !== i) {
        const tmp = working[i];
        working[i] = working[minIdx];
        working[minIdx] = tmp;
        swaps++;
      }

      transformations.push({
        id: `ss-step-${i + 1}`,
        title: `Pass ${i + 1}: Place ${working[i]} at index ${i}`,
        explanation: `Selected minimum value ${working[i]} for index ${i}. Array: [${working.join(", ")}].`,
        calculations: `Pass ${i + 1}/${n - 1} | Comparisons: ${comparisons} | Swaps: ${swaps}`,
        operations: [
          buildArray([...working], highlights),
          { type: "annotate_pointer", id: "ptr-i", target: `arr-${i}`, label: `i=${i}`, placement: "above", color: "accent" },
        ],
      });
    }

    const doneHighlights: Record<number, "warning" | "accent" | "found"> = {};
    for (let k = 0; k < n; k++) doneHighlights[k] = "found";
    transformations.push({
      id: "ss-done",
      title: "Selection Sort Complete",
      explanation: `Sorted array: [${working.join(", ")}]. Time Complexity: O(n²), Space Complexity: O(1).`,
      calculations: `Sorted [${working.join(", ")}] | Time: O(n²), Space: O(1)`,
      operations: [buildArray([...working], doneHighlights)],
    });

    return {
      topic: "Selection Sort",
      message: `Selection Sort sorted [${initialValues.join(", ")}] into [${working.join(", ")}].`,
      visual_actions: initialScene,
      visualLesson: {
        id: `selection-deterministic-${Date.now()}`,
        title: "Selection Sort",
        concept: "selection_sort",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: [`Sorted [${initialValues.join(", ")}] -> [${working.join(", ")}].`],
    };
  }

  // ==========================================================================
  // 4. Insertion Sort Simulator
  // ==========================================================================
  private static simulateInsertionSort(initialValues: number[]): TeachingResponse {
    const working = [...initialValues];
    const n = working.length;
    const buildArray = (
      arr: number[],
      highlights: Record<number, "warning" | "accent" | "found"> = {},
    ) => ({
      type: "create_array" as const,
      id: "arr",
      label: "Insertion Sort Array",
      elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
    });

    const initialScene: any[] = [buildArray(working)];
    const transformations: any[] = [];

    for (let i = 1; i < n; i++) {
      const key = working[i];
      let j = i - 1;
      while (j >= 0 && working[j] > key) {
        working[j + 1] = working[j];
        j--;
      }
      working[j + 1] = key;

      const highlights: Record<number, "warning" | "accent" | "found"> = {};
      for (let k = 0; k <= i; k++) highlights[k] = "found";
      highlights[j + 1] = "accent";

      transformations.push({
        id: `is-step-${i}`,
        title: `Insert key ${key} at index ${j + 1}`,
        explanation: `Inserted ${key} into its sorted position at index ${j + 1}. Array: [${working.join(", ")}].`,
        calculations: `Sorted prefix 0..${i}`,
        operations: [
          buildArray([...working], highlights),
          { type: "annotate_pointer", id: "ptr-key", target: `arr-${j + 1}`, label: `key=${key}`, placement: "above", color: "accent" },
        ],
      });
    }

    const doneHighlights: Record<number, "warning" | "accent" | "found"> = {};
    for (let k = 0; k < n; k++) doneHighlights[k] = "found";
    transformations.push({
      id: "is-done",
      title: "Insertion Sort Complete",
      explanation: `Sorted array: [${working.join(", ")}]. Time Complexity: O(n²) worst, O(n) best; Space: O(1).`,
      calculations: `Sorted [${working.join(", ")}] | Time: O(n²), Space: O(1)`,
      operations: [buildArray([...working], doneHighlights)],
    });

    return {
      topic: "Insertion Sort",
      message: `Insertion Sort sorted [${initialValues.join(", ")}] into [${working.join(", ")}].`,
      visual_actions: initialScene,
      visualLesson: {
        id: `insertion-deterministic-${Date.now()}`,
        title: "Insertion Sort",
        concept: "insertion_sort",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: [`Sorted [${initialValues.join(", ")}] -> [${working.join(", ")}].`],
    };
  }

  // ==========================================================================
  // 5. Binary Search Simulator
  // ==========================================================================
  private static simulateBinarySearch(
    arr: number[],
    target: number,
  ): TeachingResponse {
    const buildArray = (
      highlights: Record<number, "low" | "mid" | "high" | "found" | "eliminated"> = {},
    ) => ({
      type: "create_array" as const,
      id: "bsa",
      label: `Sorted Array (Target = ${target})`,
      elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
    });

    let low = 0;
    let high = arr.length - 1;
    const initialScene: any[] = [
      buildArray({ [low]: "low", [high]: "high" }),
      { type: "annotate_pointer", id: "ptr-low", target: `bsa-${low}`, label: "LOW", placement: "above", color: "accent" },
      { type: "annotate_pointer", id: "ptr-high", target: `bsa-${high}`, label: "HIGH", placement: "below", color: "accent" },
    ];

    const transformations: any[] = [];
    const eliminated = new Set<number>();
    let foundIdx = -1;
    let step = 1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const midVal = arr[mid];

      const h: Record<number, "low" | "mid" | "high" | "found" | "eliminated"> = {};
      eliminated.forEach((idx) => {
        h[idx] = "eliminated";
      });
      h[low] = "low";
      h[high] = "high";
      h[mid] = midVal === target ? "found" : "mid";

      if (midVal === target) {
        foundIdx = mid;
        transformations.push({
          id: `bs-found-${step++}`,
          title: `Found Target ${target} at Index ${mid}`,
          explanation: `Midpoint arr[${mid}] = ${midVal} matches target ${target}! Time Complexity: O(log n), Space: O(1).`,
          calculations: `low=${low}, high=${high}, mid=${mid} -> Match!`,
          operations: [
            buildArray(h),
            { type: "annotate_pointer", id: "ptr-mid", target: `bsa-${mid}`, label: "FOUND", placement: "above", color: "success" },
          ],
        });
        break;
      }

      if (midVal < target) {
        for (let k = low; k <= mid; k++) eliminated.add(k);
        transformations.push({
          id: `bs-step-${step++}`,
          title: `Check mid=${mid} (${midVal}) < ${target}`,
          explanation: `arr[${mid}]=${midVal} < ${target}. Eliminate left half [${low}..${mid}] and set low = ${mid + 1}.`,
          calculations: `mid = floor((${low}+${high})/2) = ${mid} | ${midVal} < ${target}`,
          operations: [
            buildArray(h),
            { type: "annotate_pointer", id: "ptr-low", target: `bsa-${low}`, label: "LOW", placement: "above", color: "accent" },
            { type: "annotate_pointer", id: "ptr-mid", target: `bsa-${mid}`, label: "MID", placement: "above", color: "warning" },
            { type: "annotate_pointer", id: "ptr-high", target: `bsa-${high}`, label: "HIGH", placement: "below", color: "accent" },
          ],
        });
        low = mid + 1;
      } else {
        for (let k = mid; k <= high; k++) eliminated.add(k);
        transformations.push({
          id: `bs-step-${step++}`,
          title: `Check mid=${mid} (${midVal}) > ${target}`,
          explanation: `arr[${mid}]=${midVal} > ${target}. Eliminate right half [${mid}..${high}] and set high = ${mid - 1}.`,
          calculations: `mid = floor((${low}+${high})/2) = ${mid} | ${midVal} > ${target}`,
          operations: [
            buildArray(h),
            { type: "annotate_pointer", id: "ptr-low", target: `bsa-${low}`, label: "LOW", placement: "above", color: "accent" },
            { type: "annotate_pointer", id: "ptr-mid", target: `bsa-${mid}`, label: "MID", placement: "above", color: "warning" },
            { type: "annotate_pointer", id: "ptr-high", target: `bsa-${high}`, label: "HIGH", placement: "below", color: "accent" },
          ],
        });
        high = mid - 1;
      }
    }

    if (foundIdx === -1) {
      const h: Record<number, "low" | "mid" | "high" | "found" | "eliminated"> = {};
      for (let k = 0; k < arr.length; k++) h[k] = "eliminated";
      transformations.push({
        id: `bs-not-found-${step}`,
        title: `Target ${target} Not Found`,
        explanation: `Search window exhausted (low > high). Target ${target} is not in [${arr.join(", ")}]. Time: O(log n).`,
        calculations: `low=${low} > high=${high} | Not found`,
        operations: [buildArray(h)],
      });
    }

    return {
      topic: "Binary Search",
      message:
        foundIdx >= 0
          ? `Binary Search found target ${target} at index ${foundIdx} in [${arr.join(", ")}].`
          : `Binary Search completed: target ${target} was not found in [${arr.join(", ")}].`,
      visual_actions: initialScene,
      visualLesson: {
        id: `bs-deterministic-${Date.now()}`,
        title: "Binary Search",
        concept: "binary_search",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: [
        `Search for ${target} in sorted array [${arr.join(", ")}].`,
        foundIdx >= 0 ? `Found at index ${foundIdx}.` : `Target not present.`,
      ],
    };
  }

  // ==========================================================================
  // 6. Binary Search Tree (BST) Simulator
  // ==========================================================================
  private static simulateBst(
    values: number[],
    searchTarget?: number,
  ): TeachingResponse {
    interface BstNode {
      val: number;
      left: BstNode | null;
      right: BstNode | null;
    }

    const insertBst = (node: BstNode | null, val: number): BstNode => {
      if (!node) return { val, left: null, right: null };
      if (val < node.val) node.left = insertBst(node.left, val);
      else if (val > node.val) node.right = insertBst(node.right, val);
      return node;
    };

    const toTree = (
      root: BstNode | null,
      highlights: Record<number, "primary" | "success" | "warning"> = {},
    ) => {
      if (!root) return [];
      const nodes: Array<{
        id: string;
        value: number;
        left?: string;
        right?: string;
        highlight?: "primary" | "success" | "warning";
      }> = [];
      const visit = (n: BstNode | null) => {
        if (!n) return;
        nodes.push({
          id: `n${n.val}`,
          value: n.val,
          left: n.left ? `n${n.left.val}` : undefined,
          right: n.right ? `n${n.right.val}` : undefined,
          highlight: highlights[n.val],
        });
        visit(n.left);
        visit(n.right);
      };
      visit(root);
      return [{ type: "create_tree" as const, id: "bst-tree", root: `n${root.val}`, nodes }];
    };

    let root: BstNode | null = null;
    let initialScene: any[] = [];
    const transformations: any[] = [];

    for (let i = 0; i < values.length; i++) {
      const val = values[i];
      root = insertBst(root, val);
      const actions = toTree(root, { [val]: "primary" });
      if (i === 0) {
        initialScene = actions;
      } else {
        transformations.push({
          id: `bst-step-${i}`,
          title: `Insert ${val}`,
          explanation: `Inserted ${val} following BST ordering (left < parent < right).`,
          operations: actions,
        });
      }
    }

    if (searchTarget !== undefined && root) {
      let curr: BstNode | null = root;
      const visited: number[] = [];
      let found = false;
      while (curr) {
        visited.push(curr.val);
        if (searchTarget === curr.val) {
          found = true;
          break;
        }
        curr = searchTarget < curr.val ? curr.left : curr.right;
      }
      const searchHighlights: Record<number, "primary" | "success" | "warning"> = {};
      for (const v of visited) {
        searchHighlights[v] = v === searchTarget && found ? "success" : "warning";
      }
      transformations.push({
        id: "bst-search-target",
        title: found ? `Search ${searchTarget} — Found` : `Search ${searchTarget} — Not Found`,
        explanation: `Traversed BST path [${visited.join(" -> ")}]: ${
          found
            ? `located ${searchTarget} using BST invariant.`
            : `reached null pointer; ${searchTarget} is not in the BST.`
        }`,
        operations: toTree(root, searchHighlights),
      });
    }

    return {
      topic: `Binary Search Tree (${values.length} Insertions)`,
      message: `Inserted [${values.join(", ")}] into a Binary Search Tree.`,
      visual_actions: initialScene,
      visualLesson: {
        id: `bst-deterministic-${Date.now()}`,
        title: `Binary Search Tree`,
        concept: "bst",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: values.map((v) => `Insert ${v} into BST.`),
    };
  }

  // ==========================================================================
  // 7. Dijkstra's Shortest Path Simulator (Graph + Distance Table + Priority Queue)
  // ==========================================================================
  private static simulateDijkstra(prompt: string): TeachingResponse {
    interface EdgeDef {
      from: string;
      to: string;
      weight: number;
    }

    // Attempt to parse explicit weighted edges like "A-B:4", "A->B(4)" (ignore English stop-words)
    const STOP_TOKENS = new Set(["TO", "BY", "IN", "ON", "OF", "AT", "BY", "STEP"]);
    const parsedEdges: EdgeDef[] = [];
    const edgeRegex =
      /\b([A-Z0-9]{1,3})\s*(?:->|--|-)\s*([A-Z0-9]{1,3})\s*(?::|=|\()\s*(\d+)\)?/g;
    let m: RegExpExecArray | null;
    while ((m = edgeRegex.exec(prompt)) !== null) {
      const from = m[1].toUpperCase();
      const to = m[2].toUpperCase();
      const weight = parseInt(m[3], 10);
      if (
        from !== to &&
        !STOP_TOKENS.has(from) &&
        !STOP_TOKENS.has(to) &&
        !Number.isNaN(weight) &&
        weight >= 0
      ) {
        parsedEdges.push({ from, to, weight });
      }
    }

    const edges: EdgeDef[] =
      parsedEdges.length >= 2
        ? parsedEdges
        : [
            { from: "A", to: "B", weight: 4 },
            { from: "A", to: "C", weight: 2 },
            { from: "B", to: "C", weight: 1 },
            { from: "B", to: "D", weight: 5 },
            { from: "C", to: "D", weight: 8 },
            { from: "C", to: "E", weight: 10 },
            { from: "D", to: "E", weight: 2 },
            { from: "D", to: "Z", weight: 6 },
            { from: "E", to: "Z", weight: 3 },
          ];

    const vertexSet = new Set<string>();
    for (const e of edges) {
      vertexSet.add(e.from);
      vertexSet.add(e.to);
    }
    const vertices = Array.from(vertexSet);

    const startMatch = prompt.match(
      /\b(?:from|start(?:ing)?(?:\s+at)?|source)\s+([A-Z0-9]{1,3})\b/i,
    );
    const startNode =
      startMatch && vertexSet.has(startMatch[1].toUpperCase())
        ? startMatch[1].toUpperCase()
        : vertices[0];

    const adj = new Map<string, Array<{ to: string; weight: number }>>();
    for (const v of vertices) adj.set(v, []);
    for (const e of edges) {
      adj.get(e.from)!.push({ to: e.to, weight: e.weight });
      adj.get(e.to)!.push({ to: e.from, weight: e.weight });
    }

    const dist = new Map<string, number>();
    const prev = new Map<string, string | null>();
    const visited = new Set<string>();
    for (const v of vertices) {
      dist.set(v, v === startNode ? 0 : Infinity);
      prev.set(v, null);
    }

    const fmtDist = (d: number) => (d === Infinity ? "∞" : String(d));

    const buildScene = (
      activeNode?: string,
      relaxedTarget?: string,
      activeEdge?: { from: string; to: string },
      finalMode = false,
    ) => {
      const treeEdgeSet = new Set<string>();
      if (finalMode) {
        for (const v of vertices) {
          const p = prev.get(v);
          if (p) {
            treeEdgeSet.add(`${p}->${v}`);
            treeEdgeSet.add(`${v}->${p}`);
          }
        }
      }

      const graphAction = {
        type: "create_graph" as const,
        id: "dijkstra-graph",
        label: `Dijkstra Shortest Path (Source: ${startNode})`,
        directed: false,
        nodes: vertices.map((v) => {
          let highlight: "target" | "mid" | "found" | undefined;
          if (finalMode) {
            highlight = dist.get(v)! < Infinity ? "found" : undefined;
          } else if (v === activeNode) {
            highlight = "mid";
          } else if (v === relaxedTarget) {
            highlight = "target";
          } else if (visited.has(v)) {
            highlight = "found";
          }
          return {
            id: v,
            label: v,
            value: fmtDist(dist.get(v)!),
            highlight,
          };
        }),
        edges: edges.map((e) => {
          const isRelaxedEdge =
            activeEdge &&
            ((e.from === activeEdge.from && e.to === activeEdge.to) ||
              (e.from === activeEdge.to && e.to === activeEdge.from));
          const isTreeEdge = treeEdgeSet.has(`${e.from}->${e.to}`);
          return {
            from: e.from,
            to: e.to,
            weight: e.weight,
            directed: false,
            highlight: isTreeEdge
              ? ("found" as const)
              : isRelaxedEdge
              ? ("target" as const)
              : undefined,
          };
        }),
      };

      const pqItems = vertices
        .filter((v) => !visited.has(v) && dist.get(v)! < Infinity)
        .sort((a, b) => dist.get(a)! - dist.get(b)!)
        .map((v, idx) => ({
          value: `${v}:${dist.get(v)}`,
          highlight:
            idx === 0 && !finalMode ? ("mid" as const) : undefined,
        }));

      const pqAction = {
        type: "create_queue" as const,
        id: "dijkstra-pq",
        label: "Priority Queue (Min-Heap)",
        elements:
          pqItems.length > 0
            ? pqItems
            : [{ value: finalMode ? "Empty (Done)" : "Empty" }],
      };

      const tableRows = vertices.map((v) => [
        v,
        fmtDist(dist.get(v)!),
        prev.get(v) ?? "-",
        visited.has(v) ? "Yes" : "No",
      ]);

      const tableHighlights: Array<{
        row: number;
        col: number;
        color: "target" | "mid" | "found";
      }> = [];
      vertices.forEach((v, idx) => {
        if (v === activeNode) {
          tableHighlights.push({ row: idx, col: 0, color: "mid" });
        } else if (v === relaxedTarget) {
          tableHighlights.push({ row: idx, col: 1, color: "target" });
        } else if (visited.has(v)) {
          tableHighlights.push({ row: idx, col: 3, color: "found" });
        }
      });

      const tableAction = {
        type: "create_matrix" as const,
        id: "dijkstra-table",
        label: "Distance & Predecessor Table",
        colHeaders: ["Node", "Dist", "Prev", "Visited"],
        rows: tableRows,
        highlights: tableHighlights,
      };

      return [graphAction, tableAction, pqAction];
    };

    const initialScene = buildScene();
    const transformations: any[] = [];
    let stepNum = 1;

    while (visited.size < vertices.length) {
      let u: string | null = null;
      let minD = Infinity;
      for (const v of vertices) {
        if (!visited.has(v) && dist.get(v)! < minD) {
          minD = dist.get(v)!;
          u = v;
        }
      }
      if (u === null) break;

      const minCandidatesSummary = vertices
        .filter((v) => !visited.has(v))
        .map((v) => `${v}:${fmtDist(dist.get(v)!)}`)
        .join(", ");

      // Mark u visited BEFORE building step visuals so the PQ pop & Visited='Yes' reflect immediately
      visited.add(u);

      // Step: Select minimum unvisited vertex u
      transformations.push({
        id: `dijkstra-visit-${stepNum++}`,
        title: `Extract Min ${u} (dist=${minD})`,
        explanation: `Pop vertex ${u} with smallest tentative distance ${minD} from Priority Queue and mark it visited.`,
        calculations: `min(${minCandidatesSummary}) = ${u} (${minD})`,
        operations: buildScene(u),
      });

      // Relax all unvisited neighbors
      for (const edge of adj.get(u) || []) {
        const v = edge.to;
        if (visited.has(v)) continue;
        const alt = dist.get(u)! + edge.weight;
        const oldDist = dist.get(v)!;
        if (alt < oldDist) {
          dist.set(v, alt);
          prev.set(v, u);
          transformations.push({
            id: `dijkstra-relax-${stepNum++}`,
            title: `Relax Edge ${u} → ${v} (new dist=${alt})`,
            explanation: `Found shorter path to ${v} via ${u}: ${dist.get(u)!} + ${edge.weight} = ${alt} < ${fmtDist(oldDist)}. Update dist[${v}] = ${alt}, prev[${v}] = ${u}.`,
            calculations: `dist[${u}] + w(${u},${v}) = ${dist.get(u)!} + ${edge.weight} = ${alt} < ${fmtDist(oldDist)}`,
            operations: buildScene(u, v, { from: u, to: v }),
          });
        }
      }
    }

    const summaryPaths = vertices
      .map((v) => `${v}:${fmtDist(dist.get(v)!)}`)
      .join(", ");

    transformations.push({
      id: `dijkstra-complete-${stepNum}`,
      title: "Shortest Paths Complete",
      explanation: `All reachable vertices settled from ${startNode}. Final shortest distances: ${summaryPaths}. Time Complexity: O((V + E) log V), Space: O(V).`,
      calculations: summaryPaths,
      operations: buildScene(undefined, undefined, undefined, true),
    });

    return {
      topic: `Dijkstra's Shortest Path from ${startNode}`,
      message: `Computed shortest paths from ${startNode} across ${vertices.length} vertices: ${summaryPaths}.`,
      visual_actions: initialScene,
      visualLesson: {
        id: `dijkstra-deterministic-${Date.now()}`,
        title: `Dijkstra's Algorithm (Source: ${startNode})`,
        concept: "dijkstra",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: transformations.map((t) => t.title),
    };
  }

  // ==========================================================================
  // 8. Tower of Hanoi Simulator (Exact Recursive Move Sequence for 4+ Disks)
  // ==========================================================================
  private static simulateTowerOfHanoi(diskCount: number): TeachingResponse {
    const pegs: Record<"A" | "B" | "C", number[]> = {
      A: Array.from({ length: diskCount }, (_, i) => i + 1), // index 0 = top (smallest disk 1)
      B: [],
      C: [],
    };

    const clonePegs = () => ({
      A: [...pegs.A],
      B: [...pegs.B],
      C: [...pegs.C],
    });

    const buildPegActions = (
      state: Record<"A" | "B" | "C", number[]>,
      movedDisk?: number,
      destPeg?: "A" | "B" | "C",
      isFinal = false,
    ) => {
      const renderPeg = (pegId: "A" | "B" | "C", label: string) => ({
        type: "create_stack" as const,
        id: `peg-${pegId.toLowerCase()}`,
        label,
        elements:
          state[pegId].length > 0
            ? state[pegId].map((d) => ({
                value: `D${d}`,
                highlight: isFinal
                  ? ("found" as const)
                  : d === movedDisk && pegId === destPeg
                  ? ("target" as const)
                  : undefined,
              }))
            : [{ value: "Empty", highlight: "eliminated" as const }],
      });

      return [
        renderPeg("A", "Peg A (Source)"),
        renderPeg("B", "Peg B (Auxiliary)"),
        renderPeg("C", "Peg C (Destination)"),
      ];
    };

    const moves: Array<{
      disk: number;
      from: "A" | "B" | "C";
      to: "A" | "B" | "C";
      snapshot: Record<"A" | "B" | "C", number[]>;
    }> = [];

    const solve = (
      n: number,
      from: "A" | "B" | "C",
      to: "A" | "B" | "C",
      aux: "A" | "B" | "C",
    ) => {
      if (n === 0) return;
      solve(n - 1, from, aux, to);
      const disk = pegs[from].shift()!;
      pegs[to].unshift(disk);
      moves.push({ disk, from, to, snapshot: clonePegs() });
      solve(n - 1, aux, to, from);
    };

    const initialSnapshot = clonePegs();
    const initialScene = buildPegActions(initialSnapshot);

    solve(diskCount, "A", "C", "B");

    const totalMoves = moves.length;
    const transformations = moves.map((mv, idx) => {
      const moveNum = idx + 1;
      const isLast = moveNum === totalMoves;
      return {
        id: `hanoi-move-${moveNum}`,
        title: `Move ${moveNum}/${totalMoves}: Disk ${mv.disk} (${mv.from} → ${mv.to})`,
        explanation: isLast
          ? `Move Disk ${mv.disk} from Peg ${mv.from} to Peg ${mv.to}. All ${diskCount} disks are now stacked on Peg C in ${totalMoves} moves! Time Complexity: O(2^n), Space: O(n).`
          : `Move Disk ${mv.disk} from top of Peg ${mv.from} to Peg ${mv.to} (never placing a larger disk onto a smaller one).`,
        calculations: `Move #${moveNum} of ${totalMoves} = 2^${diskCount} - 1`,
        operations: buildPegActions(mv.snapshot, mv.disk, mv.to, isLast),
      };
    });

    return {
      topic: `Tower of Hanoi (${diskCount} Disks, ${totalMoves} Moves)`,
      message: `Solved Tower of Hanoi for ${diskCount} disks in ${totalMoves} moves (2^${diskCount} - 1).`,
      visual_actions: initialScene,
      visualLesson: {
        id: `hanoi-deterministic-${Date.now()}`,
        title: `Tower of Hanoi (${diskCount} Disks)`,
        concept: "tower_of_hanoi",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: transformations.map((t) => t.title),
    };
  }

  // ==========================================================================
  // 9. Breadth-First Search (BFS) Simulator (Graph + Queue + Traversal Table)
  // ==========================================================================
  private static simulateBfs(prompt: string): TeachingResponse {
    interface BfsEdge {
      from: string;
      to: string;
    }

    // Dynamically parse explicit graph edges like "A-B", "B->C", "0-1" (ignore hyphenated English prose like "step-by")
    const parsedEdges: BfsEdge[] = [];
    const edgeRegex = /\b([A-Z0-9]{1,2})\s*(?:->|--|-)\s*([A-Z0-9]{1,2})\b/g;
    let m: RegExpExecArray | null;
    while ((m = edgeRegex.exec(prompt)) !== null) {
      const u = m[1].toUpperCase();
      const v = m[2].toUpperCase();
      if (u !== v && !(Number.isNaN(Number(u)) && Number.isNaN(Number(v)) && u.length > 1 && v.length > 1)) {
        parsedEdges.push({ from: u, to: v });
      }
    }

    const edges: BfsEdge[] =
      parsedEdges.length >= 2
        ? parsedEdges
        : [
            { from: "A", to: "B" },
            { from: "A", to: "C" },
            { from: "B", to: "D" },
            { from: "B", to: "E" },
            { from: "C", to: "F" },
            { from: "E", to: "F" },
          ];

    const vertexSet = new Set<string>();
    for (const e of edges) {
      vertexSet.add(e.from);
      vertexSet.add(e.to);
    }
    const vertices = Array.from(vertexSet);

    const startMatch = prompt.match(
      /\b(?:from|start(?:ing)?(?:\s+at)?|root|source)\s+([A-Z0-9]{1,3})\b/i,
    );
    const startNode =
      startMatch && vertexSet.has(startMatch[1].toUpperCase())
        ? startMatch[1].toUpperCase()
        : vertices[0];

    const isDirected = /\bdirected\b/i.test(prompt) || /->/.test(prompt);
    const adj = new Map<string, string[]>();
    for (const v of vertices) adj.set(v, []);
    for (const e of edges) {
      if (!adj.get(e.from)!.includes(e.to)) adj.get(e.from)!.push(e.to);
      if (!isDirected && !adj.get(e.to)!.includes(e.from)) {
        adj.get(e.to)!.push(e.from);
      }
    }

    const discovered = new Set<string>([startNode]);
    const visited = new Set<string>();
    const parent = new Map<string, string | null>([[startNode, null]]);
    const level = new Map<string, number>([[startNode, 0]]);
    for (const v of vertices) {
      if (!parent.has(v)) parent.set(v, null);
    }
    const queue: string[] = [startNode];
    const order: string[] = [];

    const buildScene = (
      activeNode?: string,
      newlyDiscovered: string[] = [],
      finalMode = false,
    ) => {
      const graphAction = {
        type: "create_graph" as const,
        id: "bfs-graph",
        label: `Breadth-First Search (Start: ${startNode})`,
        directed: isDirected,
        nodes: vertices.map((v) => {
          let highlight: "target" | "mid" | "found" | undefined;
          if (finalMode) {
            highlight = visited.has(v) ? "found" : undefined;
          } else if (v === activeNode) {
            highlight = "mid";
          } else if (newlyDiscovered.includes(v)) {
            highlight = "target";
          } else if (visited.has(v)) {
            highlight = "found";
          }
          const lvlStr = level.has(v) ? `L${level.get(v)}` : "unvisited";
          return {
            id: v,
            label: v,
            value: lvlStr,
            highlight,
          };
        }),
        edges: edges.map((e) => {
          const isActiveTreeEdge =
            (activeNode === e.from && newlyDiscovered.includes(e.to)) ||
            (!isDirected &&
              activeNode === e.to &&
              newlyDiscovered.includes(e.from));
          const inTree =
            parent.get(e.to) === e.from ||
            (!isDirected && parent.get(e.from) === e.to);
          return {
            from: e.from,
            to: e.to,
            directed: isDirected,
            highlight: isActiveTreeEdge
              ? ("target" as const)
              : inTree
              ? ("found" as const)
              : undefined,
          };
        }),
      };

      const queueAction = {
        type: "create_queue" as const,
        id: "bfs-queue",
        label: "FIFO Traversal Queue",
        elements:
          queue.length > 0
            ? queue.map((v, idx) => ({
                value: v,
                highlight:
                  idx === 0
                    ? ("mid" as const)
                    : newlyDiscovered.includes(v)
                    ? ("target" as const)
                    : undefined,
              }))
            : [{ value: finalMode ? "Empty (Done)" : "Empty", highlight: "eliminated" as const }],
      };

      const tableRows = vertices.map((v) => [
        v,
        visited.has(v) ? "Visited" : discovered.has(v) ? "Queued" : "Unvisited",
        level.has(v) ? String(level.get(v)) : "-",
        parent.get(v) ?? "-",
      ]);

      const tableHighlights: Array<{
        row: number;
        col: number;
        color: "target" | "mid" | "found";
      }> = [];
      vertices.forEach((v, idx) => {
        if (v === activeNode) {
          tableHighlights.push({ row: idx, col: 0, color: "mid" });
        } else if (newlyDiscovered.includes(v)) {
          tableHighlights.push({ row: idx, col: 1, color: "target" });
        } else if (visited.has(v)) {
          tableHighlights.push({ row: idx, col: 1, color: "found" });
        }
      });

      const tableAction = {
        type: "create_matrix" as const,
        id: "bfs-state-table",
        label: "BFS Traversal State",
        colHeaders: ["Node", "State", "Level", "Parent"],
        rows: tableRows,
        highlights: tableHighlights,
      };

      return [graphAction, queueAction, tableAction];
    };

    const initialScene = buildScene(undefined, [startNode]);
    const transformations: any[] = [];
    let stepNum = 1;

    while (queue.length > 0) {
      const u = queue.shift()!;
      visited.add(u);
      order.push(u);

      const newlyDiscovered: string[] = [];
      for (const v of adj.get(u) || []) {
        if (!discovered.has(v)) {
          discovered.add(v);
          parent.set(v, u);
          level.set(v, (level.get(u) ?? 0) + 1);
          queue.push(v);
          newlyDiscovered.push(v);
        }
      }

      transformations.push({
        id: `bfs-step-${stepNum++}`,
        title:
          newlyDiscovered.length > 0
            ? `Visit ${u} & Enqueue [${newlyDiscovered.join(", ")}]`
            : `Visit ${u} (No New Neighbors)`,
        explanation:
          newlyDiscovered.length > 0
            ? `Dequeue ${u} (level ${level.get(u)}), mark it visited, and enqueue unvisited neighbors [${newlyDiscovered.join(", ")}] at level ${(level.get(u) ?? 0) + 1}.`
            : `Dequeue ${u} (level ${level.get(u)}) and mark it visited. All neighbors are already discovered.`,
        calculations: `Visited Order: [${order.join(" → ")}] | Queue: [${queue.join(", ")}]`,
        operations: buildScene(u, newlyDiscovered),
      });
    }

    transformations.push({
      id: `bfs-complete-${stepNum}`,
      title: "BFS Traversal Complete",
      explanation: `Queue is empty. Complete Breadth-First traversal order from ${startNode}: [${order.join(" → ")}]. Time Complexity: O(V + E), Space: O(V).`,
      calculations: `Order: [${order.join(" → ")}]`,
      operations: buildScene(undefined, [], true),
    });

    return {
      topic: `Breadth-First Search from ${startNode}`,
      message: `BFS traversal order from ${startNode}: [${order.join(" → ")}].`,
      visual_actions: initialScene,
      visualLesson: {
        id: `bfs-deterministic-${Date.now()}`,
        title: `Breadth-First Search (Start: ${startNode})`,
        concept: "bfs",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: transformations.map((t) => t.title),
    };
  }

  // ==========================================================================
  // 10. Merge Sort Simulator (Divide & Conquer Trace + Multiset Verification)
  // ==========================================================================
  private static simulateMergeSort(initialValues: number[]): TeachingResponse {
    const working = [...initialValues];
    const n = working.length;
    const transformations: any[] = [];
    const explanationSteps: string[] = [];
    let stepNum = 1;
    let comparisons = 0;

    const buildArray = (
      arr: number[],
      highlights: Record<number, "warning" | "accent" | "found" | "mid"> = {},
      label: string = "Merge Sort Array",
    ) => ({
      type: "create_array" as const,
      id: "arr",
      label,
      elements: arr.map((val, idx) => ({ value: val, highlight: highlights[idx] })),
    });

    const initialScene: any[] = [
      buildArray(working, {}, `Merge Sort Input [${working.join(", ")}]`),
      {
        type: "annotate_pointer",
        id: "ptr-left",
        target: "arr-0",
        label: "L=0",
        placement: "above",
        color: "accent",
      },
      {
        type: "annotate_pointer",
        id: "ptr-right",
        target: `arr-${Math.max(0, n - 1)}`,
        label: `R=${Math.max(0, n - 1)}`,
        placement: "below",
        color: "warning",
      },
    ];

    const recordDivide = (l: number, m: number, r: number) => {
      const highlights: Record<number, "warning" | "accent" | "found" | "mid"> = {};
      for (let i = l; i <= m; i++) highlights[i] = "accent";
      for (let i = m + 1; i <= r; i++) highlights[i] = "warning";
      const leftSlice = working.slice(l, m + 1);
      const rightSlice = working.slice(m + 1, r + 1);
      const title = `Split [${l}..${r}] at mid=${m}`;
      explanationSteps.push(title);
      transformations.push({
        id: `merge-divide-${stepNum++}`,
        title,
        explanation: `Divide subarray indices [${l}..${r}] at mid=${m} into Left [${leftSlice.join(", ")}] and Right [${rightSlice.join(", ")}].`,
        calculations: `mid = floor((${l} + ${r}) / 2) = ${m} | Left=[${leftSlice.join(", ")}] | Right=[${rightSlice.join(", ")}]`,
        operations: [
          buildArray(working, highlights, `Divide [${l}..${r}] → [${l}..${m}] | [${m + 1}..${r}]`),
          {
            type: "annotate_pointer",
            id: "ptr-left",
            target: `arr-${l}`,
            label: `L=${l}`,
            placement: "above",
            color: "accent",
          },
          {
            type: "annotate_pointer",
            id: "ptr-mid",
            target: `arr-${m}`,
            label: `M=${m}`,
            placement: "below",
            color: "mid",
          },
          ...(r > l
            ? [
                {
                  type: "annotate_pointer",
                  id: "ptr-right",
                  target: `arr-${r}`,
                  label: `R=${r}`,
                  placement: "above",
                  color: "warning",
                },
              ]
            : []),
        ],
      });
    };

    const mergeSortRange = (l: number, r: number) => {
      if (l >= r) return;
      const m = Math.floor((l + r) / 2);
      recordDivide(l, m, r);
      mergeSortRange(l, m);
      mergeSortRange(m + 1, r);

      const leftArr = working.slice(l, m + 1);
      const rightArr = working.slice(m + 1, r + 1);
      let i = 0;
      let j = 0;
      let k = l;
      const localSorted: number[] = [];

      while (i < leftArr.length && j < rightArr.length) {
        comparisons++;
        if (leftArr[i] <= rightArr[j]) {
          working[k] = leftArr[i];
          localSorted.push(leftArr[i]);
          i++;
        } else {
          working[k] = rightArr[j];
          localSorted.push(rightArr[j]);
          j++;
        }
        k++;
      }
      while (i < leftArr.length) {
        working[k++] = leftArr[i];
        localSorted.push(leftArr[i]);
        i++;
      }
      while (j < rightArr.length) {
        working[k++] = rightArr[j];
        localSorted.push(rightArr[j]);
        j++;
      }

      const highlights: Record<number, "warning" | "accent" | "found" | "mid"> = {};
      for (let idx = l; idx <= r; idx++) highlights[idx] = "found";
      const title = `Merge [${l}..${m}] & [${m + 1}..${r}]`;
      explanationSteps.push(title);
      transformations.push({
        id: `merge-combine-${stepNum++}`,
        title,
        explanation: `Merge sorted halves [${leftArr.join(", ")}] and [${rightArr.join(", ")}] into [${localSorted.join(", ")}] at indices [${l}..${r}].`,
        calculations: `Merged=[${localSorted.join(", ")}] | Cumulative Comparisons=${comparisons}`,
        operations: [
          buildArray(working, highlights, `Merged [${l}..${r}] = [${localSorted.join(", ")}]`),
          {
            type: "annotate_pointer",
            id: "ptr-left",
            target: `arr-${l}`,
            label: `L=${l}`,
            placement: "above",
            color: "found",
          },
          {
            type: "annotate_pointer",
            id: "ptr-right",
            target: `arr-${r}`,
            label: `R=${r}`,
            placement: "below",
            color: "found",
          },
        ],
      });
    };

    mergeSortRange(0, n - 1);

    const verification = verifySortingResult(initialValues, working, "Merge Sort");
    const finalHighlights: Record<number, "found"> = {};
    for (let idx = 0; idx < n; idx++) finalHighlights[idx] = "found";
    const summaryTitle = "Merge Sort Complete";
    explanationSteps.push(summaryTitle);
    transformations.push({
      id: "merge-complete",
      title: summaryTitle,
      explanation: `Sorted array [${working.join(", ")}] in ${comparisons} comparisons. Verified multiset preservation=${verification.verified}. Time Complexity: O(n log n), Space Complexity: O(n).`,
      calculations: `Output=[${working.join(", ")}] | Comparisons=${comparisons} | O(n log n)`,
      operations: [buildArray(working, finalHighlights, `Sorted: [${working.join(", ")}]`)],
    });

    return {
      topic: `Merge Sort (${n} Elements)`,
      message: `Merge Sort sorted [${initialValues.join(", ")}] → [${working.join(", ")}] using recursive divide-and-conquer in ${comparisons} comparisons.`,
      visual_actions: initialScene,
      visualLesson: {
        id: `merge-sort-deterministic-${Date.now()}`,
        title: `Merge Sort [${initialValues.join(", ")}]`,
        concept: "merge_sort",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: explanationSteps,
    };
  }

  // ==========================================================================
  // 11. Banker's Algorithm Simulator (Need Matrix, Work Vector & Safe Sequence)
  // ==========================================================================
  private static simulateBankersAlgorithm(prompt: string): TeachingResponse {
    // Default textbook Silberschatz instance (P0..P4, Resources A,B,C -> Safe Sequence <P1, P3, P4, P0, P2>)
    const input: BankersInput = {
      processes: ["P0", "P1", "P2", "P3", "P4"],
      resources: ["A", "B", "C"],
      allocation: [
        [0, 1, 0],
        [2, 0, 0],
        [3, 0, 2],
        [2, 1, 1],
        [0, 0, 2],
      ],
      max: [
        [7, 5, 3],
        [3, 2, 2],
        [9, 0, 2],
        [2, 2, 2],
        [4, 3, 3],
      ],
      available: [3, 3, 2],
    };

    // Allow overriding initial available triple if prompt specifies "available [x, y, z]" or "available x y z"
    const availMatch = prompt.match(/available\s*[:=]?\s*\[?\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\]?/i);
    if (availMatch) {
      input.available = [
        parseInt(availMatch[1], 10),
        parseInt(availMatch[2], 10),
        parseInt(availMatch[3], 10),
      ];
    }

    const solution = solveBankersAlgorithm(input);
    const verification = verifyBankersResult(input, solution.safeSequence);
    const completedSet = new Set<string>();

    const buildMatrices = (
      currentWork: number[],
      activeProc?: string,
      safeSeq: string[] = [],
      showNeed: boolean = true,
    ) => {
      const rows = input.processes.map((proc, idx) => {
        const alloc = input.allocation[idx].join(" ");
        const max = input.max[idx].join(" ");
        const need = showNeed ? solution.need[idx].join(" ") : "Pending";
        const status =
          proc === activeProc
            ? "RUNNING"
            : completedSet.has(proc)
            ? "FINISHED"
            : "Waiting";
        return [proc, alloc, max, need, status];
      });

      const highlights: Array<{ row: number; col: number; color: "found" | "mid" | "target" }> = [];
      input.processes.forEach((proc, idx) => {
        if (proc === activeProc) {
          highlights.push({ row: idx, col: 0, color: "mid" });
          highlights.push({ row: idx, col: 3, color: "target" });
        } else if (completedSet.has(proc)) {
          highlights.push({ row: idx, col: 4, color: "found" });
        }
      });

      return [
        {
          type: "create_matrix" as const,
          id: "bankers-table",
          label: "Banker's Algorithm Resource Matrix (A B C)",
          colHeaders: ["Process", "Allocation", "Max", "Need (Max-Alloc)", "Status"],
          rows,
          highlights,
        },
        {
          type: "create_array" as const,
          id: "work-vector",
          label: `Available / Work Vector (A=${currentWork[0]}, B=${currentWork[1]}, C=${currentWork[2]})`,
          elements: input.resources.map((resName, idx) => ({
            value: `${resName}:${currentWork[idx]}`,
            highlight: activeProc ? ("found" as const) : ("mid" as const),
          })),
        },
        {
          type: "create_array" as const,
          id: "safe-seq-array",
          label: "Safe Execution Sequence",
          elements:
            safeSeq.length > 0
              ? safeSeq.map((p) => ({ value: p, highlight: "found" as const }))
              : [{ value: "None", highlight: "mid" as const }],
        },
      ];
    };

    const initialScene = buildMatrices([...input.available], undefined, [], true);
    const transformations: any[] = [];
    const explanationSteps: string[] = [];

    const needStepTitle = "Compute Need = Max - Allocation";
    explanationSteps.push(needStepTitle);
    transformations.push({
      id: "bankers-need-init",
      title: needStepTitle,
      explanation: `Calculate Need[i] = Max[i] - Allocation[i] for every process. Initial Work = Available = [${input.available.join(", ")}].`,
      calculations: input.processes
        .map((p, i) => `${p}: [${solution.need[i].join(",")}]`)
        .join(" | "),
      operations: buildMatrices([...input.available], undefined, [], true),
    });

    const runningSeq: string[] = [];
    for (const s of solution.steps) {
      completedSet.add(s.process);
      runningSeq.push(s.process);
      const title = `Grant ${s.process}: Need [${s.needRow.join(",")}] ≤ Work [${s.workBefore.join(",")}]`;
      explanationSteps.push(title);
      transformations.push({
        id: `bankers-step-${s.step}`,
        title,
        explanation: `${s.process} finishes because Need [${s.needRow.join(", ")}] ≤ Work [${s.workBefore.join(", ")}]. After execution it releases Allocation back to Work → [${s.workAfter.join(", ")}].`,
        calculations: `Work: [${s.workBefore.join(",")}] + Alloc(${s.process}) = [${s.workAfter.join(",")}] | Safe=<${runningSeq.join(", ")}>`,
        operations: buildMatrices(s.workAfter, s.process, [...runningSeq], true),
      });
    }

    const finalTitle = solution.isSafe
      ? `System Safe: <${solution.safeSequence.join(", ")}>`
      : "System Unsafe (Deadlock Possible)";
    explanationSteps.push(finalTitle);
    transformations.push({
      id: "bankers-complete",
      title: finalTitle,
      explanation: solution.isSafe
        ? `All ${input.processes.length} processes can complete without deadlock. Verified safe sequence: <${solution.safeSequence.join(", ")}> (Verified=${verification.verified}).`
        : `No safe sequence exists with Work=[${input.available.join(", ")}] — deadlock could occur.`,
      calculations: `Safe Sequence: <${solution.safeSequence.join(", ")}> | Complexity: O(m * n^2)`,
      operations: buildMatrices(
        solution.steps.length > 0
          ? solution.steps[solution.steps.length - 1].workAfter
          : input.available,
        undefined,
        solution.safeSequence,
        true,
      ),
    });

    return {
      topic: "Banker's Algorithm (Deadlock Avoidance)",
      message: solution.isSafe
        ? `Banker's Algorithm found verified safe sequence <${solution.safeSequence.join(", ")}> starting from Available=[${input.available.join(", ")}].`
        : `Banker's Algorithm determined the state is UNSAFE starting from Available=[${input.available.join(", ")}].`,
      visual_actions: initialScene,
      visualLesson: {
        id: `bankers-deterministic-${Date.now()}`,
        title: "Banker's Algorithm Safety Check",
        concept: "bankers_algorithm",
        initialScene,
        transformations,
        capabilities: ["explain", "code", "analyze", "practice"],
      },
      explanation_steps: explanationSteps,
    };
  }

  // ==========================================================================
  // 12. TCP Three-Way Handshake Simulator (Sequence Actors, Messages & States)
  // ==========================================================================
  private static simulateTcpHandshake(prompt: string): TeachingResponse {
    const clientSeqMatch = prompt.match(/client\s*seq\s*=\s*(\d+)|\bseq\s*=\s*(\d+)/i);
    const clientIsn = clientSeqMatch
      ? parseInt(clientSeqMatch[1] || clientSeqMatch[2], 10)
      : 100;
    const serverIsn = 300;

    const buildStateTable = (
      clientState: string,
      serverState: string,
      lastSegment: string,
      seqAck: string,
    ) => ({
      type: "create_matrix" as const,
      id: "tcp-state-table",
      label: "TCP Connection State & Sequence Numbers",
      colHeaders: ["Endpoint / Step", "State", "Segment", "Seq / Ack"],
      rows: [
        ["Client", clientState, lastSegment, seqAck],
        ["Server", serverState, lastSegment, `Client ISN=${clientIsn}, Server ISN=${serverIsn}`],
      ],
      highlights: [
        { row: 0, col: 1, color: clientState === "ESTABLISHED" ? ("found" as const) : ("mid" as const) },
        { row: 1, col: 1, color: serverState === "ESTABLISHED" ? ("found" as const) : ("mid" as const) },
      ],
    });

    const initialScene: any[] = [
      {
        type: "create_box",
        id: "client",
        label: "Client\nState: CLOSED",
        role: "actor",
        style: { backgroundColor: "#dbeafe", strokeColor: "#2563eb" },
      },
      {
        type: "create_box",
        id: "server",
        label: "Server\nState: LISTEN",
        role: "actor",
        style: { backgroundColor: "#ede9fe", strokeColor: "#7c3aed" },
      },
      buildStateTable("CLOSED", "LISTEN", "Idle", `ISN_c=${clientIsn}, ISN_s=${serverIsn}`),
    ];

    const transformations: any[] = [
      {
        id: "tcp-step-1-syn",
        title: `Step 1: Client sends SYN (seq=${clientIsn})`,
        explanation: `Client initiates the active open by transmitting a SYN segment with Initial Sequence Number seq=${clientIsn}, transitioning from CLOSED to SYN-SENT.`,
        calculations: `Flags: SYN=1 | seq=${clientIsn} | Client: CLOSED → SYN-SENT`,
        operations: [
          {
            type: "update",
            target: "client",
            label: "Client\nState: SYN-SENT",
          },
          {
            type: "create_arrow",
            id: "msg-syn",
            from: "client",
            to: "server",
            label: `1. SYN (seq=${clientIsn})`,
            direction: "forward",
            role: "message",
          },
          buildStateTable("SYN-SENT", "LISTEN", "SYN", `seq=${clientIsn}`),
        ],
      },
      {
        id: "tcp-step-2-syn-ack",
        title: `Step 2: Server replies SYN-ACK (seq=${serverIsn}, ack=${clientIsn + 1})`,
        explanation: `Server receives SYN (seq=${clientIsn}), allocates connection state, transitions to SYN-RECEIVED, and responds with SYN-ACK acknowledging client ISN+1 (${clientIsn + 1}) and sending its own seq=${serverIsn}.`,
        calculations: `Flags: SYN=1, ACK=1 | seq=${serverIsn}, ack=${clientIsn + 1}`,
        operations: [
          {
            type: "update",
            target: "server",
            label: "Server\nState: SYN-RECEIVED",
          },
          {
            type: "create_arrow",
            id: "msg-syn-ack",
            from: "server",
            to: "client",
            label: `2. SYN-ACK (seq=${serverIsn}, ack=${clientIsn + 1})`,
            direction: "forward",
            role: "message",
          },
          buildStateTable("SYN-SENT", "SYN-RECEIVED", "SYN-ACK", `seq=${serverIsn}, ack=${clientIsn + 1}`),
        ],
      },
      {
        id: "tcp-step-3-ack",
        title: `Step 3: Client sends ACK (seq=${clientIsn + 1}, ack=${serverIsn + 1})`,
        explanation: `Client verifies ack=${clientIsn + 1}, enters ESTABLISHED, and sends final ACK (ack=${serverIsn + 1}). Upon receipt, Server enters ESTABLISHED — full-duplex TCP connection is open.`,
        calculations: `Flags: ACK=1 | seq=${clientIsn + 1}, ack=${serverIsn + 1} | Both ESTABLISHED`,
        operations: [
          {
            type: "update",
            target: "client",
            label: "Client\nState: ESTABLISHED",
          },
          {
            type: "update",
            target: "server",
            label: "Server\nState: ESTABLISHED",
          },
          {
            type: "create_arrow",
            id: "msg-ack",
            from: "client",
            to: "server",
            label: `3. ACK (seq=${clientIsn + 1}, ack=${serverIsn + 1})`,
            direction: "forward",
            role: "message",
          },
          buildStateTable("ESTABLISHED", "ESTABLISHED", "ACK", `seq=${clientIsn + 1}, ack=${serverIsn + 1}`),
        ],
      },
    ];

    return {
      topic: "TCP Three-Way Handshake",
      message: `TCP Three-Way Handshake complete: Client SYN(seq=${clientIsn}) → Server SYN-ACK(seq=${serverIsn}, ack=${clientIsn + 1}) → Client ACK(seq=${clientIsn + 1}, ack=${serverIsn + 1}) → ESTABLISHED.`,
      visual_actions: initialScene,
      visualLesson: {
        id: `tcp-handshake-deterministic-${Date.now()}`,
        title: "TCP Three-Way Handshake",
        concept: "tcp_handshake",
        initialScene,
        transformations,
        capabilities: ["explain", "analyze", "practice"],
      },
      explanation_steps: transformations.map((t) => t.title),
    };
  }
}
