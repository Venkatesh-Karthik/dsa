/**
 * SMART ZERO Homepage — Deterministic Photosynthesis Interactive Whiteboard Demo
 *
 * Pure local deterministic dataset (zero network / AI calls on homepage load).
 * Models inputs (Light Energy, Water, Carbon Dioxide), internal chloroplast
 * stages (Thylakoid Light Reactions, Calvin Cycle), and outputs (Glucose, Oxygen)
 * with stable identifiers, relational edges, and 5 progressive playback steps.
 */

export type DemoNodeCategory = "input" | "process" | "output";

export interface PhotosynthesisNode {
  id: string;
  label: string;
  formula?: string;
  category: DemoNodeCategory;
  /** Logical SVG canvas coordinates (viewBox 0 0 820 460) */
  x: number;
  y: number;
  width: number;
  height: number;
  summary: string;
  mechanism: string;
  metrics: Array<{ label: string; value: string }>;
  stepIntroduced: number;
}

export interface PhotosynthesisEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  stepActive: number;
  tone: "blue" | "cyan" | "violet" | "emerald";
}

export interface PhotosynthesisStep {
  index: number;
  title: string;
  stageTag: string;
  explanation: string;
  equationHighlight: string;
  focusNodeId: string;
  activeNodeIds: string[];
  activeEdgeIds: string[];
}

export const PHOTOSYNTHESIS_NODES: PhotosynthesisNode[] = [
  {
    id: "light-energy",
    label: "Light Energy",
    formula: "hν (400–700 nm)",
    category: "input",
    x: 42,
    y: 54,
    width: 176,
    height: 76,
    summary:
      "Solar photons strike chlorophyll a & b pigments embedded in thylakoid membranes.",
    mechanism:
      "Excitation raises electrons in Photosystem II (P680) and Photosystem I (P700) to drive electron transport.",
    metrics: [
      { label: "Peak Absorption", value: "Blue & Red" },
      { label: "Location", value: "Thylakoid" },
    ],
    stepIntroduced: 0,
  },
  {
    id: "water-input",
    label: "Water",
    formula: "6 H₂O",
    category: "input",
    x: 42,
    y: 192,
    width: 176,
    height: 76,
    summary:
      "Absorbed via roots and transported through xylem into leaf mesophyll cells.",
    mechanism:
      "Photolysis splits H₂O into electrons (e⁻), hydrogen ions (H⁺), and molecular oxygen gas (O₂).",
    metrics: [
      { label: "Role", value: "Electron Donor" },
      { label: "Byproduct", value: "O₂ Gas" },
    ],
    stepIntroduced: 1,
  },
  {
    id: "co2-input",
    label: "Carbon Dioxide",
    formula: "6 CO₂",
    category: "input",
    x: 42,
    y: 330,
    width: 176,
    height: 76,
    summary:
      "Diffuses into leaf air spaces through microscopic stomata on the epidermis.",
    mechanism:
      "Enters the stroma where RuBisCO fixes inorganic carbon into organic 3-carbon chains.",
    metrics: [
      { label: "Entry", value: "Stomata" },
      { label: "Enzyme", value: "RuBisCO" },
    ],
    stepIntroduced: 3,
  },
  {
    id: "thylakoid-process",
    label: "Light Reactions",
    formula: "ATP + NADPH",
    category: "process",
    x: 318,
    y: 102,
    width: 210,
    height: 98,
    summary:
      "Converts solar photon energy into chemical energy carriers inside stacked thylakoid grana.",
    mechanism:
      "Proton gradient across the thylakoid membrane powers ATP synthase while NADP⁺ reduces to NADPH.",
    metrics: [
      { label: "Compartment", value: "Thylakoid Membrane" },
      { label: "Carriers", value: "ATP, NADPH" },
    ],
    stepIntroduced: 0,
  },
  {
    id: "calvin-cycle",
    label: "Calvin Cycle",
    formula: "C-Fixation",
    category: "process",
    x: 318,
    y: 264,
    width: 210,
    height: 98,
    summary:
      "Light-independent stromal reactions reduce CO₂ using ATP and NADPH into G3P sugars.",
    mechanism:
      "Three turns yield net glyceraldehyde-3-phosphate (G3P), regenerating RuBP to sustain the cycle.",
    metrics: [
      { label: "Compartment", value: "Chloroplast Stroma" },
      { label: "Key Output", value: "G3P → Glucose" },
    ],
    stepIntroduced: 2,
  },
  {
    id: "oxygen-output",
    label: "Oxygen",
    formula: "6 O₂ ↑",
    category: "output",
    x: 614,
    y: 108,
    width: 168,
    height: 78,
    summary:
      "Released through stomata into the atmosphere as a vital byproduct of splitting water.",
    mechanism:
      "Every two water molecules oxidized yield one O₂ molecule inside the thylakoid lumen.",
    metrics: [
      { label: "Source", value: "Water Splitting" },
      { label: "State", value: "Diffused Gas" },
    ],
    stepIntroduced: 1,
  },
  {
    id: "glucose-output",
    label: "Glucose",
    formula: "C₆H₁₂O₆",
    category: "output",
    x: 614,
    y: 274,
    width: 168,
    height: 78,
    summary:
      "Stable 6-carbon carbohydrate storing captured solar energy for cellular growth and respiration.",
    mechanism:
      "Polymerizes into starch reserves or enters sucrose transport throughout plant tissues.",
    metrics: [
      { label: "Energy Stored", value: "2870 kJ/mol" },
      { label: "Carbons", value: "6 C Atoms" },
    ],
    stepIntroduced: 4,
  },
];

export const PHOTOSYNTHESIS_EDGES: PhotosynthesisEdge[] = [
  {
    id: "edge-light-thylakoid",
    from: "light-energy",
    to: "thylakoid-process",
    label: "Photons excite chlorophyll",
    stepActive: 0,
    tone: "cyan",
  },
  {
    id: "edge-water-thylakoid",
    from: "water-input",
    to: "thylakoid-process",
    label: "Photolysis (e⁻ + H⁺)",
    stepActive: 1,
    tone: "blue",
  },
  {
    id: "edge-thylakoid-oxygen",
    from: "thylakoid-process",
    to: "oxygen-output",
    label: "Releases O₂",
    stepActive: 1,
    tone: "emerald",
  },
  {
    id: "edge-thylakoid-calvin",
    from: "thylakoid-process",
    to: "calvin-cycle",
    label: "ATP + NADPH",
    stepActive: 2,
    tone: "violet",
  },
  {
    id: "edge-co2-calvin",
    from: "co2-input",
    to: "calvin-cycle",
    label: "Carbon fixation",
    stepActive: 3,
    tone: "blue",
  },
  {
    id: "edge-calvin-glucose",
    from: "calvin-cycle",
    to: "glucose-output",
    label: "Synthesizes C₆H₁₂O₆",
    stepActive: 4,
    tone: "emerald",
  },
];

export const PHOTOSYNTHESIS_STEPS: PhotosynthesisStep[] = [
  {
    index: 0,
    title: "Photon Capture in Chlorophyll",
    stageTag: "Inputs → Thylakoid",
    explanation:
      "Light energy strikes pigment complexes inside chloroplast thylakoids, energizing electrons to initiate photosynthesis.",
    equationHighlight: "Light Energy (hν) + Chlorophyll → Excited e⁻",
    focusNodeId: "light-energy",
    activeNodeIds: ["light-energy", "thylakoid-process"],
    activeEdgeIds: ["edge-light-thylakoid"],
  },
  {
    index: 1,
    title: "Photolysis of Water & O₂ Release",
    stageTag: "Water Splitting",
    explanation:
      "Water splits inside the thylakoid lumen to replenish electrons and release oxygen gas through leaf stomata.",
    equationHighlight: "2 H₂O → 4 H⁺ + 4 e⁻ + O₂ ↑",
    focusNodeId: "water-input",
    activeNodeIds: [
      "light-energy",
      "water-input",
      "thylakoid-process",
      "oxygen-output",
    ],
    activeEdgeIds: [
      "edge-light-thylakoid",
      "edge-water-thylakoid",
      "edge-thylakoid-oxygen",
    ],
  },
  {
    index: 2,
    title: "Energy Transfer via ATP & NADPH",
    stageTag: "Carrier Coupling",
    explanation:
      "High-energy ATP and NADPH shuttles transfer captured energy from the thylakoid membrane into the surrounding stroma.",
    equationHighlight: "ADP + Pᵢ + NADP⁺ → ATP + NADPH",
    focusNodeId: "thylakoid-process",
    activeNodeIds: [
      "light-energy",
      "water-input",
      "thylakoid-process",
      "calvin-cycle",
      "oxygen-output",
    ],
    activeEdgeIds: [
      "edge-light-thylakoid",
      "edge-water-thylakoid",
      "edge-thylakoid-oxygen",
      "edge-thylakoid-calvin",
    ],
  },
  {
    index: 3,
    title: "Carbon Fixation in the Calvin Cycle",
    stageTag: "Stroma Cycle",
    explanation:
      "Atmospheric CO₂ enters the stroma and binds to 5-carbon RuBP via RuBisCO, powered by ATP and NADPH.",
    equationHighlight: "6 CO₂ + RuBP → 12 3-PGA → G3P",
    focusNodeId: "co2-input",
    activeNodeIds: [
      "light-energy",
      "water-input",
      "co2-input",
      "thylakoid-process",
      "calvin-cycle",
      "oxygen-output",
    ],
    activeEdgeIds: [
      "edge-light-thylakoid",
      "edge-water-thylakoid",
      "edge-thylakoid-oxygen",
      "edge-thylakoid-calvin",
      "edge-co2-calvin",
    ],
  },
  {
    index: 4,
    title: "Glucose Synthesis & Balanced System",
    stageTag: "Complete Pathway",
    explanation:
      "G3P sugars assemble into glucose (C₆H₁₂O₆), completing the transformation from sunlight, water, and CO₂ into stored chemical energy.",
    equationHighlight: "6 CO₂ + 6 H₂O + Light → C₆H₁₂O₆ + 6 O₂",
    focusNodeId: "glucose-output",
    activeNodeIds: [
      "light-energy",
      "water-input",
      "co2-input",
      "thylakoid-process",
      "calvin-cycle",
      "oxygen-output",
      "glucose-output",
    ],
    activeEdgeIds: [
      "edge-light-thylakoid",
      "edge-water-thylakoid",
      "edge-thylakoid-oxygen",
      "edge-thylakoid-calvin",
      "edge-co2-calvin",
      "edge-calvin-glucose",
    ],
  },
];
