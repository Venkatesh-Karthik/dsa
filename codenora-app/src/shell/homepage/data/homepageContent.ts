/**
 * SMART ZERO Homepage — Structured Content Data
 *
 * Keeps deterministic demonstration data, product experience narratives,
 * and learning domain illustrations decoupled from presentation components
 * and authenticated user workspace records.
 */

export type ProductExperienceId = "notebook" | "classroom";

export interface NotebookSamplePage {
  id: string;
  label: string;
  title: string;
  noteTag: string;
  bodyNote: string;
  equation: string;
  accent: string;
}

export const VISUAL_NOTEBOOK_PAGES: NotebookSamplePage[] = [
  {
    id: "nb-page-1",
    label: "Page 1 · Kinematics",
    title: "Projectile Motion Sketch",
    noteTag: "Vector Decomposition",
    bodyNote:
      "Split initial velocity v₀ into horizontal (v₀ cos θ) and vertical (v₀ sin θ) components directly on canvas.",
    equation: "y(t) = v₀·sin(θ)·t − ½gt²",
    accent: "#2563EB",
  },
  {
    id: "nb-page-2",
    label: "Page 2 · Graph Notes",
    title: "Shortest Path Sketchbook",
    noteTag: "Multi-page Note",
    bodyNote:
      "Pin freehand annotations beside structured nodes, export to .excalidraw or PNG, and switch pages cleanly.",
    equation: "dist[v] = min(dist[v], dist[u] + w(u,v))",
    accent: "#7C3AED",
  },
  {
    id: "nb-page-3",
    label: "Page 3 · Lab Synthesis",
    title: "Energy Conservation Sheet",
    noteTag: "Shape & Ink Layer",
    bodyNote:
      "Organize sketches, arrows, and callout boxes across pages without losing spatial context.",
    equation: "ΔE = ΔK + ΔU = 0",
    accent: "#0284C7",
  },
];

export interface ClassroomDemoStep {
  id: string;
  stepLabel: string;
  title: string;
  explanation: string;
  modeBadge: "Lecture Mode" | "Collaborative Mode" | "Review Mode";
  activeNodes: number[];
  highlightIndex: number;
}

export const CLASSROOM_DEMO_STEPS: ClassroomDemoStep[] = [
  {
    id: "cls-1",
    stepLabel: "Step 1 of 3",
    title: "Teacher Broadcasts Template",
    explanation:
      "Instructor locks baseline graph elements and guides the class viewport through Binary Search midpoint partitioning.",
    modeBadge: "Lecture Mode",
    activeNodes: [0, 1, 2, 3, 4, 5, 6],
    highlightIndex: 3,
  },
  {
    id: "cls-2",
    stepLabel: "Step 2 of 3",
    title: "Live Student Workspace",
    explanation:
      "Students join via 6-character room code, annotate active intervals on their personal boards, and submit snapshots.",
    modeBadge: "Collaborative Mode",
    activeNodes: [4, 5, 6],
    highlightIndex: 5,
  },
  {
    id: "cls-3",
    stepLabel: "Step 3 of 3",
    title: "Visual Feedback & Grading",
    explanation:
      "Teachers review submissions side-by-side and overlay non-destructive ink feedback and rubric scores.",
    modeBadge: "Review Mode",
    activeNodes: [5],
    highlightIndex: 5,
  },
];

export interface LearningDomainSpec {
  id: "cs" | "algorithms" | "math" | "physics" | "chemistry" | "biology";
  label: string;
  headline: string;
  description: string;
  notation: string;
  accentColor: string;
}

export const LEARNING_DOMAINS: LearningDomainSpec[] = [
  {
    id: "cs",
    label: "Computer Science",
    headline: "Memory & Pointer Graphs",
    description:
      "Trace linked structures, stack frames, and state machines visually instead of memorizing static textbook boxes.",
    notation: "head → [10] → [15] → [20] → null",
    accentColor: "#38BDF8",
  },
  {
    id: "algorithms",
    label: "Algorithms",
    headline: "Stepwise Frontier Relaxation",
    description:
      "Inspect how Dijkstra, BFS, or divide-and-conquer search spaces shrink and settle step by step.",
    notation: "O((V + E) log V) · A → B → D → K → P",
    accentColor: "#60A5FA",
  },
  {
    id: "math",
    label: "Mathematics",
    headline: "Functions, Tangents & Vectors",
    description:
      "Plot slopes, geometric transformations, and coordinate relationships with clean proportional guides.",
    notation: "f′(x) = lim_{h→0} (f(x+h) − f(x)) / h",
    accentColor: "#A78BFA",
  },
  {
    id: "physics",
    label: "Physics",
    headline: "Force Vectors & Energy Balance",
    description:
      "Model normal forces, gravity, acceleration vectors, and kinetic-potential energy exchanges on an open grid.",
    notation: "ΣF = m·a · K + U = const",
    accentColor: "#38BDF8",
  },
  {
    id: "chemistry",
    label: "Chemistry",
    headline: "Molecular Bonds & Reaction Paths",
    description:
      "Visualize covalent bond orders, dipole angles, and stoichiometric transitions clearly.",
    notation: "H — O — H  (104.5°) · O═C═O",
    accentColor: "#818CF8",
  },
  {
    id: "biology",
    label: "Biology",
    headline: "Cellular Pathways & Organelles",
    description:
      "Break down multi-stage biological processes like photosynthesis and cellular respiration into causal flows.",
    notation: "6 CO₂ + 6 H₂O + hν → C₆H₁₂O₆ + 6 O₂",
    accentColor: "#34D399",
  },
];

export interface GuestSampleItem {
  id: string;
  title: string;
  subtitle: string;
  targetSection: "demo" | "experiences" | "intelligence";
  domainId?: LearningDomainSpec["id"];
  badge: string;
}

export const GUEST_SAMPLE_EXPLORATIONS: GuestSampleItem[] = [
  {
    id: "sample-photosynthesis",
    title: "Photosynthesis Interactive Flow",
    subtitle:
      "5-step chloroplast pathway with clickable inputs, carriers & outputs.",
    targetSection: "demo",
    badge: "Interactive Canvas",
  },
  {
    id: "sample-notebook-pages",
    title: "Multi-Page Visual Notebook",
    subtitle: "Explore layered pages, freehand sketches & equation notes.",
    targetSection: "experiences",
    badge: "Visual Notebook",
  },
  {
    id: "sample-dijkstra-algo",
    title: "Algorithms & Scientific Visuals",
    subtitle: "Inspect graph relaxation, vectors, bonds & biological systems.",
    targetSection: "intelligence",
    domainId: "algorithms",
    badge: "Visual Intelligence",
  },
];
