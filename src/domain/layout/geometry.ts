// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Layout primitives: geometry constants, the ELK option builder and the edge
// re-anchoring helper (the LCA fix). Imports no engine; sizes are parameters.

import { own } from "#domain/shared/own.ts";
import type { Membership } from "./membership.ts";

/** Node / group geometry a layout uses (each surface tunes its own). */
export interface Geometry {
  nodeW: number;
  nodeH: number;
  /** Breathing room between a container border and children. */
  groupPad: number;
  /** Extra for the container label. */
  groupPadTop: number;
  /** Outer containers get more padding. */
  groupExtraPerDepth: number;
  /** dagre fallback: stacked top-padding band per nested level. */
  groupLabelStep: number;
  elkGroupPad: number;
  elkGroupPadTop: number;
  /** ELK gap between ranks. */
  elkBetweenLayers: number;
  /** ELK gap between siblings. */
  elkNodeNode: number;
}
/** ELK spacing overrides. */
export interface ElkSpacingBase { betweenLayers?: number; nodeNode?: number }
/** ELK layout options (string values, as elkjs takes them). */
export type ElkOptions = Record<string, string>;
/** The group fields the layout helpers walk. */
export interface LayoutGroup { id: string; parent?: string }
/** A positioned node. */
export interface XY { x: number; y: number }
/** The node fields the layouts read; `label` is the box of a name drawn below the node. */
export interface LayoutNode { id: string; label?: { width: number; height: number; placement?: string }; width?: number; height?: number }
/** The edge fields the layouts read; `label` is the box of its text, which ELK keeps room for. */
export interface LayoutEdge { id: string; source: string; target: string; label?: { width: number; height: number } }

/** Default node/group geometry. A caller may override any field. */
export const DEFAULT_GEOMETRY: Geometry = {
  nodeW: 180,
  nodeH: 130,
  groupPad: 40,          // breathing room between a container border and children
  groupPadTop: 56,       // extra for the container label
  groupExtraPerDepth: 16, // outer containers get more padding
  groupLabelStep: 34,    // dagre fallback: stacked top-padding band per nested level
  elkGroupPad: 48,
  elkGroupPadTop: 72,
  elkBetweenLayers: 140, // ELK gap between ranks
  elkNodeNode: 70,       // ELK gap between siblings
};

/** ELK spacing applied at the root AND inside every group so nodes never end up
 *  adjacent-tight. `scale` (>1) loosens for small per-beat diagrams; `base`
 *  overrides the between-layers / node-node gaps (surfaces tune these). */
export function elkSpacing(scale = 1, base: ElkSpacingBase = {}): ElkOptions {
  const betweenLayers = base.betweenLayers ?? 140; // gap between ranks (arrow length)
  const nodeNode = base.nodeNode ?? 70;            // gap between siblings in a rank
  const s = (n: number): string => String(Math.round(n * scale));
  return {
    "elk.layered.spacing.nodeNodeBetweenLayers": s(betweenLayers),
    "elk.spacing.nodeNode": s(nodeNode),
    "elk.spacing.edgeNode": s(40),
    "elk.layered.spacing.edgeNodeBetweenLayers": s(40),
    // Read per container under INCLUDE_CHILDREN, so it sits with the spacing:
    // more crossing-minimisation passes (fewer crossings, shorter edges).
    "elk.layered.thoroughness": "30",
    // Break cycles against the author's order: the first node given stays first.
    "elk.layered.cycleBreaking.strategy": "GREEDY_MODEL_ORDER",
  };
}

/** Graph-level ELK options for the layered compound layout with orthogonal
 *  edge routing. `dir` is "LR" (horizontal) or "TB" (vertical). Identical on
 *  both renderers — the one place the algorithm config lives. */
export function elkGraphOptions(dir: string = "TB", scale = 1, base: ElkSpacingBase = {}): ElkOptions {
  const isH = dir !== "TB";
  return {
    "elk.algorithm": "layered",
    "elk.direction": isH ? "RIGHT" : "DOWN",
    "elk.hierarchyHandling": "INCLUDE_CHILDREN",
    "elk.edgeRouting": "ORTHOGONAL",
    // Emit routing points in absolute/ROOT coords (see reanchorEdgePoints note).
    "elk.json.edgeCoords": "ROOT",
    ...elkSpacing(scale, base),
    "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
    "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
  };
}

/** Per-group ELK padding string for a container node. */
export function elkGroupPadding(geom: Pick<Geometry, "elkGroupPad" | "elkGroupPadTop"> = DEFAULT_GEOMETRY): string {
  return `[top=${geom.elkGroupPadTop},left=${geom.elkGroupPad},bottom=${geom.elkGroupPad},right=${geom.elkGroupPad}]`;
}

/** Depth of a group in the parent chain (0 = root-level). */
export function groupDepth(id: string, groupById: ReadonlyMap<string, LayoutGroup>): number {
  let d = 0, cur = groupById.get(id);
  const seen = new Set<string>();
  while (cur?.parent && groupById.has(cur.parent) && !seen.has(cur.id)) {
    seen.add(cur.id); d++; cur = groupById.get(cur.parent);
  }
  return d;
}

// ── Edge re-anchoring ────────────────────
// elkjs ignores `elk.json.edgeCoords: ROOT` — section points come back relative
// to the LEAST-COMMON-ANCESTOR container of the edge's endpoints, not to ROOT.
// So an edge whose endpoints both sit inside a container is offset by that
// container's origin, landing its arrowhead in the void. These helpers compute
// the LCA so the renderer can shift each edge's points by the LCA's absolute
// position.

/** Ancestor group chain of a service, outermost → innermost. */
export function ancestorsOf(svcId: string, membership: Readonly<Membership>, groupById: ReadonlyMap<string, LayoutGroup>): string[] {
  const chain: string[] = [];
  let g: string | undefined = own(membership, svcId);
  const seen = new Set<string>();
  while (g && groupById.has(g) && !seen.has(g)) { seen.add(g); chain.push(g); g = groupById.get(g)?.parent; }
  return chain.reverse();
}

/** Least-common-ancestor container id of two services, or null (→ ROOT). */
export function lcaContainer(src: string, tgt: string, membership: Readonly<Membership>, groupById: ReadonlyMap<string, LayoutGroup>): string | null {
  const a = ancestorsOf(src, membership, groupById);
  const b = ancestorsOf(tgt, membership, groupById);
  let lca: string | null = null;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) lca = a[i]; else break;
  }
  return lca;
}
