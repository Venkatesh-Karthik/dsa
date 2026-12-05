/**
 * Scientific Visualization Library — SMART ZERO Phase III
 *
 * Structured, editable scientific primitives:
 * - Chemistry: Atoms, Molecules, Single/Double/Triple Bonds, Chemical Annotations
 * - Physics: Force Vectors, Motion/Velocity/Acceleration Indicators, Energy Bars
 * - Circuits: Resistor, Capacitor, Inductor, Battery, Ground, Switch, LED, Meters & Wires
 * - Biology & Scientific Structures: Cell, Nucleus, Mitochondria, Membrane, DNA, Process
 */

import {
  newElement,
  newLinearElement,
  newArrowElement,
  newTextElement,
  newElementWith,
} from "@excalidraw/element";
import { ROUNDNESS } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import { PALETTE, FONT_FAMILY } from "./design-tokens";

export interface SciencePrimitiveResult {
  primaryElement: ExcalidrawElement;
  allElements: ExcalidrawElement[];
  bounds: { x: number; y: number; width: number; height: number };
}

function stampIds(elements: ExcalidrawElement[]): void {
  for (const el of elements) {
    if (el.customData?.dslId) (el as any).id = el.customData.dslId;
  }
}

// ============================================================================
// 1. CHEMISTRY: ATOMS & MOLECULES
// ============================================================================

export interface AtomSpec {
  id: string;
  symbol: string;
  label?: string;
  dx?: number; // relative offset from molecule origin
  dy?: number;
  charge?: string;
  highlight?: boolean;
}

export interface BondSpec {
  from: string;
  to: string;
  order?: 1 | 2 | 3;
  label?: string;
}

export interface MoleculePrimitiveProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  formula?: string;
  atoms?: AtomSpec[];
  bonds?: BondSpec[];
}

const DEFAULT_MOLECULE_ATOMS: AtomSpec[] = [
  { id: "o", symbol: "O", dx: 120, dy: 64 },
  { id: "h1", symbol: "H", dx: 48, dy: 128 },
  { id: "h2", symbol: "H", dx: 192, dy: 128 },
];

const DEFAULT_MOLECULE_BONDS: BondSpec[] = [
  { from: "o", to: "h1", order: 1 },
  { from: "o", to: "h2", order: 1 },
];

export function validateMoleculeStructure(props: MoleculePrimitiveProps): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const atoms = props.atoms ?? DEFAULT_MOLECULE_ATOMS;
  const bonds = props.bonds ?? DEFAULT_MOLECULE_BONDS;
  const atomIds = new Set(atoms.map((a) => a.id));
  if (atoms.length === 0) errors.push("Molecule must have at least one atom.");
  for (const b of bonds) {
    if (!atomIds.has(b.from)) errors.push(`Bond references unknown atom '${b.from}'.`);
    if (!atomIds.has(b.to)) errors.push(`Bond references unknown atom '${b.to}'.`);
  }
  return { valid: errors.length === 0, errors };
}

export function addAtom(
  props: MoleculePrimitiveProps,
  atom: AtomSpec,
): MoleculePrimitiveProps {
  return { ...props, atoms: [...(props.atoms ?? DEFAULT_MOLECULE_ATOMS), atom] };
}

export function addBond(
  props: MoleculePrimitiveProps,
  bond: BondSpec,
): MoleculePrimitiveProps {
  return { ...props, bonds: [...(props.bonds ?? DEFAULT_MOLECULE_BONDS), bond] };
}

export function createMoleculePrimitive(
  props: MoleculePrimitiveProps,
): SciencePrimitiveResult {
  const {
    id,
    x,
    y,
    title = "Molecule (H₂O)",
    formula,
    atoms = DEFAULT_MOLECULE_ATOMS,
    bonds = DEFAULT_MOLECULE_BONDS,
  } = props;

  const groupId = `${id}-chem-group`;
  const allElements: ExcalidrawElement[] = [];

  const atomPositions = new Map<string, { cx: number; cy: number }>();
  let maxRight = 240;
  let maxBottom = 180;
  atoms.forEach((atom, idx) => {
    const dx = atom.dx ?? 60 + idx * 80;
    const dy = atom.dy ?? 96;
    atomPositions.set(atom.id, { cx: x + dx, cy: y + dy });
    maxRight = Math.max(maxRight, dx + 60);
    maxBottom = Math.max(maxBottom, dy + 60);
  });

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width: maxRight,
    height: maxBottom,
    strokeColor: PALETTE.cyan500,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "science-molecule",
      atomCount: atoms.length,
      bondCount: bonds.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: formula ? `${title} · ${formula}` : title,
      x: x + 12,
      y: y + 8,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
  );

  // Bonds (1 = single, 2 = double, 3 = triple)
  bonds.forEach((bond, bIdx) => {
    const p1 = atomPositions.get(bond.from);
    const p2 = atomPositions.get(bond.to);
    if (!p1 || !p2) return;
    const order = bond.order ?? 1;
    const dx = p2.cx - p1.cx;
    const dy = p2.cy - p1.cy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const offsets = order === 1 ? [0] : order === 2 ? [-4, 4] : [-5, 0, 5];

    offsets.forEach((off, lineIdx) => {
      allElements.push(
        newLinearElement({
          type: "line",
          x: Math.round(p1.cx + nx * off),
          y: Math.round(p1.cy + ny * off),
          points: [pointFrom(0, 0), pointFrom(Math.round(dx), Math.round(dy))],
          strokeColor: PALETTE.slate700,
          strokeWidth: 2,
          roughness: 0,
          groupIds: [groupId],
          customData: {
            dslId: `${id}__bond_${bIdx}_${lineIdx}`,
            semanticId: id,
            subId: `bond_${bIdx}_${lineIdx}`,
            order,
            isAiTeaching: true,
          },
        }),
      );
    });
  });

  // Atoms
  atoms.forEach((atom) => {
    const pos = atomPositions.get(atom.id)!;
    const r = 22;
    allElements.push(
      newElement({
        type: "ellipse",
        x: pos.cx - r,
        y: pos.cy - r,
        width: r * 2,
        height: r * 2,
        strokeColor: atom.highlight ? PALETTE.blue600 : PALETTE.cyan600,
        backgroundColor: atom.highlight ? PALETTE.blue50 : PALETTE.cyan50,
        fillStyle: "solid",
        strokeWidth: atom.highlight ? 2.5 : 1.75,
        roughness: 0,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__atom_${atom.id}`,
          semanticId: id,
          subId: `atom_${atom.id}`,
          symbol: atom.symbol,
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: atom.charge ? `${atom.symbol}${atom.charge}` : atom.symbol,
        x: pos.cx - 8,
        y: pos.cy - 9,
        fontSize: 14,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__atom_lbl_${atom.id}`,
          semanticId: id,
          subId: `atom_lbl_${atom.id}`,
          isAiTeaching: true,
        },
      }),
    );
  });

  stampIds(allElements);
  return {
    primaryElement: container,
    allElements,
    bounds: { x, y, width: maxRight, height: maxBottom },
  };
}

// ============================================================================
// 2. PHYSICS: FORCES, MOTION & ENERGY
// ============================================================================

export type PhysicsVectorKind = "force" | "velocity" | "acceleration";

export interface PhysicsForceSpec {
  id?: string;
  label: string;
  dx: number;
  dy: number;
  kind?: PhysicsVectorKind;
}

export interface PhysicsDiagramProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  bodyLabel?: string;
  forces?: PhysicsForceSpec[];
  energyLevels?: Array<{ label: string; value: number; max?: number; color?: string }>;
}

export function createPhysicsDiagramPrimitive(
  props: PhysicsDiagramProps,
): SciencePrimitiveResult {
  const {
    id,
    x,
    y,
    title = "Free-Body & Motion",
    bodyLabel = "m",
    forces = [
      { label: "N", dx: 0, dy: -64, kind: "force" },
      { label: "mg", dx: 0, dy: 64, kind: "force" },
      { label: "F", dx: 76, dy: 0, kind: "force" },
      { label: "v", dx: 54, dy: -20, kind: "velocity" },
    ],
    energyLevels = [],
  } = props;

  const width = energyLevels.length > 0 ? 360 : 280;
  const height = 230;
  const groupId = `${id}-physics-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: PALETTE.slate300,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "science-physics",
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: title,
      x: x + 12,
      y: y + 8,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
  );

  const cx = x + (energyLevels.length > 0 ? 115 : width / 2);
  const cy = y + 122;

  allElements.push(
    newElement({
      type: "rectangle",
      x: cx - 28,
      y: cy - 22,
      width: 56,
      height: 44,
      strokeColor: PALETTE.slate700,
      backgroundColor: PALETTE.slate100,
      fillStyle: "solid",
      strokeWidth: 2,
      roughness: 0,
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
      groupIds: [groupId],
      customData: { dslId: `${id}__body`, semanticId: id, subId: "body", isAiTeaching: true },
    }),
    newTextElement({
      text: bodyLabel,
      x: cx - 8,
      y: cy - 9,
      fontSize: 13,
      fontFamily: FONT_FAMILY.MONO,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__body_lbl`, semanticId: id, subId: "body_lbl", isAiTeaching: true },
    }),
  );

  forces.forEach((f, idx) => {
    const color =
      f.kind === "velocity"
        ? PALETTE.emerald600
        : f.kind === "acceleration"
        ? PALETTE.amber600
        : PALETTE.blue600;
    allElements.push(
      newArrowElement({
        type: "arrow",
        x: cx,
        y: cy,
        points: [pointFrom(0, 0), pointFrom(f.dx, f.dy)],
        strokeColor: color,
        strokeWidth: 2.25,
        strokeStyle: f.kind === "acceleration" ? "dashed" : "solid",
        roughness: 0,
        endArrowhead: "arrow",
        groupIds: [groupId],
        customData: {
          dslId: `${id}__force_${idx}`,
          semanticId: id,
          subId: `force_${idx}`,
          kind: f.kind || "force",
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: f.label,
        x: cx + f.dx + (f.dx >= 0 ? 6 : -18),
        y: cy + f.dy + (f.dy >= 0 ? 2 : -16),
        fontSize: 11,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: color,
        groupIds: [groupId],
        customData: { dslId: `${id}__force_lbl_${idx}`, semanticId: id, subId: `force_lbl_${idx}`, isAiTeaching: true },
      }),
    );
  });

  energyLevels.forEach((en, idx) => {
    const max = en.max ?? 100;
    const barW = Math.max(8, Math.round((en.value / max) * 100));
    const ex = x + 230;
    const ey = y + 54 + idx * 36;
    allElements.push(
      newTextElement({
        text: `${en.label}: ${en.value}`,
        x: ex,
        y: ey,
        fontSize: 10,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__en_lbl_${idx}`, semanticId: id, subId: `en_lbl_${idx}`, isAiTeaching: true },
      }),
      newElement({
        type: "rectangle",
        x: ex,
        y: ey + 14,
        width: barW,
        height: 12,
        strokeColor: en.color || PALETTE.amber600,
        backgroundColor: en.color || PALETTE.amber500,
        fillStyle: "solid",
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__en_bar_${idx}`, semanticId: id, subId: `en_bar_${idx}`, isAiTeaching: true },
      }),
    );
  });

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

// ============================================================================
// 3. CIRCUIT VISUALIZATION ELEMENTS
// ============================================================================

export type CircuitComponentKind =
  | "resistor"
  | "capacitor"
  | "inductor"
  | "battery"
  | "voltage_source"
  | "ground"
  | "switch"
  | "led"
  | "ammeter"
  | "voltmeter";

export interface CircuitComponentSpec {
  id: string;
  kind: CircuitComponentKind;
  label?: string;
  dx?: number;
  dy?: number;
}

export interface CircuitWireSpec {
  from: string;
  to: string;
  label?: string;
}

export interface CircuitPrimitiveProps {
  id: string;
  x: number;
  y: number;
  title?: string;
  components?: CircuitComponentSpec[];
  wires?: CircuitWireSpec[];
}

export function createCircuitPrimitive(
  props: CircuitPrimitiveProps,
): SciencePrimitiveResult {
  const {
    id,
    x,
    y,
    title = "Circuit Diagram",
    components = [
      { id: "v1", kind: "battery", label: "5V", dx: 40, dy: 90 },
      { id: "r1", kind: "resistor", label: "220Ω", dx: 160, dy: 50 },
      { id: "d1", kind: "led", label: "LED", dx: 280, dy: 90 },
      { id: "g1", kind: "ground", label: "GND", dx: 160, dy: 150 },
    ],
    wires = [
      { from: "v1", to: "r1" },
      { from: "r1", to: "d1" },
      { from: "d1", to: "g1" },
      { from: "g1", to: "v1" },
    ],
  } = props;

  const width = 380;
  const height = 220;
  const groupId = `${id}-circuit-group`;
  const allElements: ExcalidrawElement[] = [];

  const container = newElement({
    type: "rectangle",
    x,
    y,
    width,
    height,
    strokeColor: PALETTE.slate300,
    backgroundColor: PALETTE.white,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "science-circuit",
      componentCount: components.length,
      isAiTeaching: true,
    },
  });
  allElements.push(container);

  allElements.push(
    newTextElement({
      text: title,
      x: x + 12,
      y: y + 8,
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate800,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
  );

  const compCenters = new Map<string, { cx: number; cy: number }>();
  components.forEach((comp, idx) => {
    const cx = x + (comp.dx ?? 60 + idx * 80);
    const cy = y + (comp.dy ?? 110);
    compCenters.set(comp.id, { cx, cy });
  });

  // Wires
  wires.forEach((w, wIdx) => {
    const p1 = compCenters.get(w.from);
    const p2 = compCenters.get(w.to);
    if (!p1 || !p2) return;
    allElements.push(
      newLinearElement({
        type: "line",
        x: p1.cx,
        y: p1.cy,
        points: [pointFrom(0, 0), pointFrom(p2.cx - p1.cx, p2.cy - p1.cy)],
        strokeColor: PALETTE.slate700,
        strokeWidth: 1.75,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__wire_${wIdx}`, semanticId: id, subId: `wire_${wIdx}`, isAiTeaching: true },
      }),
    );
  });

  // Component symbols
  components.forEach((comp) => {
    const { cx, cy } = compCenters.get(comp.id)!;
    const isCircle =
      comp.kind === "voltage_source" ||
      comp.kind === "led" ||
      comp.kind === "ammeter" ||
      comp.kind === "voltmeter";

    allElements.push(
      newElement({
        type: isCircle ? "ellipse" : "rectangle",
        x: cx - 22,
        y: cy - 16,
        width: 44,
        height: 32,
        strokeColor: PALETTE.amber600,
        backgroundColor: PALETTE.amber50,
        fillStyle: "solid",
        strokeWidth: 1.75,
        roughness: 0,
        groupIds: [groupId],
        customData: {
          dslId: `${id}__comp_${comp.id}`,
          semanticId: id,
          subId: `comp_${comp.id}`,
          componentKind: comp.kind,
          isAiTeaching: true,
        },
      }),
      newTextElement({
        text: comp.label || comp.kind.toUpperCase(),
        x: cx - 18,
        y: cy - 8,
        fontSize: 10,
        fontFamily: FONT_FAMILY.MONO,
        strokeColor: PALETTE.slate900,
        groupIds: [groupId],
        customData: { dslId: `${id}__comp_lbl_${comp.id}`, semanticId: id, subId: `comp_lbl_${comp.id}`, isAiTeaching: true },
      }),
    );
  });

  stampIds(allElements);
  return { primaryElement: container, allElements, bounds: { x, y, width, height } };
}

// ============================================================================
// 4. BIOLOGICAL & SCIENTIFIC STRUCTURES
// ============================================================================

export type BioStructureKind =
  | "cell"
  | "chloroplast"
  | "organelle"
  | "nucleus"
  | "mitochondria"
  | "membrane"
  | "dna_helix"
  | "enzyme_substrate";

export interface BioStructureProps {
  id: string;
  x: number;
  y: number;
  kind?: BioStructureKind;
  title?: string;
  labels?: string[];
  width?: number;
  height?: number;
}

export function createBioStructurePrimitive(
  props: BioStructureProps,
): SciencePrimitiveResult {
  const {
    id,
    x,
    y,
    kind = "cell",
    title = "Biological Structure",
    labels = ["Membrane", "Cytoplasm", "Nucleus"],
  } = props;

  const cleanLabels = labels.filter((l) => typeof l === "string" && l.trim().length > 0);
  const longestLineChars = Math.max(
    title.length,
    ...cleanLabels.map((l) => l.length + 2),
    18,
  );
  const dynamicW = Math.max(
    props.width ?? 280,
    Math.min(480, Math.round(longestLineChars * 7.2 + 72)),
  );
  const labelRowsH = Math.max(cleanLabels.length * 18, 36);
  const organelleHeight = kind === "chloroplast" || kind === "cell" || kind === "nucleus" ? 86 : 44;
  const dynamicH = Math.max(
    props.height ?? 200,
    Math.round(52 + organelleHeight + labelRowsH + 24),
  );
  const width = dynamicW;
  const height = dynamicH;

  const groupId = `${id}-bio-group`;
  const allElements: ExcalidrawElement[] = [];

  const outer = newElement({
    type: kind === "membrane" || kind === "enzyme_substrate" ? "rectangle" : "ellipse",
    x,
    y,
    width,
    height,
    strokeColor: PALETTE.emerald600,
    backgroundColor: PALETTE.emerald50,
    fillStyle: "solid",
    strokeWidth: 2,
    roughness: 0,
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS },
    groupIds: [groupId],
    customData: {
      dslId: id,
      semanticId: id,
      subId: "container",
      role: "science-bio",
      bioKind: kind,
      isAiTeaching: true,
    },
  });
  allElements.push(outer);

  if (kind === "cell" || kind === "nucleus") {
    allElements.push(
      newElement({
        type: "ellipse",
        x: x + Math.round(width * 0.34),
        y: y + 42,
        width: Math.round(width * 0.32),
        height: 68,
        strokeColor: PALETTE.purple600,
        backgroundColor: PALETTE.purple50,
        fillStyle: "solid",
        strokeWidth: 1.75,
        roughness: 0,
        groupIds: [groupId],
        customData: { dslId: `${id}__nucleus`, semanticId: id, subId: "nucleus", isAiTeaching: true },
      }),
    );
  } else if (kind === "chloroplast" || kind === "organelle") {
    // Inner thylakoid/compartment discs inside chloroplast/organelle
    const discW = Math.round(Math.min(72, width * 0.22));
    const discY = y + 46;
    const leftDiscX = x + Math.round(width * 0.26);
    const rightDiscX = x + Math.round(width * 0.56);
    for (const [subKey, dx] of [
      ["thylakoid_1", leftDiscX],
      ["thylakoid_2", rightDiscX],
    ] as const) {
      allElements.push(
        newElement({
          type: "ellipse",
          x: dx,
          y: discY,
          width: discW,
          height: 54,
          strokeColor: PALETTE.emerald600,
          backgroundColor: "#bbf7d0",
          fillStyle: "solid",
          strokeWidth: 1.75,
          roughness: 0,
          groupIds: [groupId],
          customData: { dslId: `${id}__${subKey}`, semanticId: id, subId: subKey, isAiTeaching: true },
        }),
      );
    }
  }

  allElements.push(
    newTextElement({
      text: title,
      x: x + Math.round(width * 0.14),
      y: y + 14,
      width: Math.round(width * 0.72),
      textAlign: "center",
      fontSize: 13,
      fontFamily: FONT_FAMILY.SANS,
      strokeColor: PALETTE.slate900,
      groupIds: [groupId],
      customData: { dslId: `${id}__title`, semanticId: id, subId: "title", isAiTeaching: true },
    }),
  );

  const labelStartY = y + 46 + organelleHeight + 4;
  cleanLabels.forEach((lbl, idx) => {
    allElements.push(
      newTextElement({
        text: `• ${lbl}`,
        x: x + Math.round(width * 0.14),
        y: labelStartY + idx * 18,
        fontSize: 11,
        fontFamily: FONT_FAMILY.SANS,
        strokeColor: PALETTE.slate700,
        groupIds: [groupId],
        customData: { dslId: `${id}__lbl_${idx}`, semanticId: id, subId: `lbl_${idx}`, isAiTeaching: true },
      }),
    );
  });

  stampIds(allElements);
  return { primaryElement: outer, allElements, bounds: { x, y, width, height } };
}

export function updateSciencePrimitive(
  existingElements: readonly ExcalidrawElement[],
  updates: { x?: number; y?: number },
): ExcalidrawElement[] {
  if (existingElements.length === 0) return [];
  const primary =
    existingElements.find((e) => e.customData?.subId === "container") ||
    existingElements[0];
  const dx = Math.round((updates.x ?? primary.x) - primary.x);
  const dy = Math.round((updates.y ?? primary.y) - primary.y);

  return existingElements.map((el) =>
    newElementWith(el as any, {
      x: Math.round(el.x + dx),
      y: Math.round(el.y + dy),
      isDeleted: false,
    }),
  );
}
