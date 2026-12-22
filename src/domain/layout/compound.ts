// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The compound (nested containers) layout of an architecture:
//   • ELK layered layout with orthogonal edge routing;
//   • the LCA edge re-anchor fix, decided PER EDGE (elkjs returns section
//     points relative to the least-common-ancestor container on ≈0.9 and to the
//     root on newer versions — see readCompoundLayout);
//   • a `spacing` scale and parameterised node/group geometry.
//
// This module is pure: it builds the graph an engine lays out and reads the
// engine's answer back into positioned nodes. The engine call itself is a port
// (ports.ts), orchestrated by engine.ts.
import { dict, own } from "#domain/shared/own.ts";
import {
  DEFAULT_GEOMETRY, elkGraphOptions, elkGroupPadding, elkSpacing,
  groupDepth, lcaContainer,
} from "./geometry.ts";
import type { Geometry, LayoutEdge, LayoutNode, XY } from "./geometry.ts";
import { resolveVariant, variantKey } from "#domain/providers/aws/groups.ts";
import type { GroupVariant, GroupVariantId } from "#domain/providers/aws/groups.ts";
import type { Membership, ResolvedGroup } from "./membership.ts";
import type { LayoutGraph, LayoutGraphEdge, LayoutGraphNode } from "./layout-graph.ts";

/** A group as the layouts take it (resolveGroupsAndMembership's output). */
export type EngineGroup = Pick<ResolvedGroup, "id" | "parent" | "variant" | "icon" | "pill" | "pillOverlay" | "pillSide"> & { label?: unknown };
export interface LayoutOptions {
  direction?: "LR" | "TB" | string;
  /** Node/group size overrides (see DEFAULT_GEOMETRY). */
  geometry?: Partial<Geometry> | null;
  /** ELK spacing scale (default 1). */
  spacing?: number;
  /** Apply the LCA edge re-anchor (elkjs ≈0.9); default false. */
  reanchorEdges?: boolean;
  /** Group nodes selectable/draggable; default false. */
  groupsInteractive?: boolean;
  groups?: readonly EngineGroup[];
  /** Ids of collapsed groups. */
  collapsed?: ReadonlySet<string> | null;
}
/** The `data` of a laid-out group node. */
export type GroupNodeData = {
  label: unknown;
  variant: GroupVariantId;
  icon?: string;
  pill?: unknown;
  pillOverlay?: unknown;
  pillSide?: unknown;
  /** null when no collapsed set was given. */
  collapsed?: boolean | null;
  collapsible?: boolean;
};
/** A laid-out group (container) node. */
export type GroupLayoutNode = {
  id: string;
  type: "group";
  position: XY;
  data: GroupNodeData;
  style: GroupStyle;
  selectable: boolean;
  draggable: boolean;
};
/** A positioned service node. */
export type Positioned<N> = N & { position: XY };
export interface ElkLayoutResult<N> {
  nodes: (GroupLayoutNode | Positioned<N>)[];
  /** Edge id → absolute routing points. */
  edgePaths: Record<string, XY[]>;
}
interface Box { x: number; y: number; w: number; h: number }

/** Merge caller geometry over the defaults. */
const geomOf = (g: Partial<Geometry> | null | undefined): Geometry => ({ ...DEFAULT_GEOMETRY, ...(g || {}) });

/** Everything readCompoundLayout needs besides the engine's answer. */
export interface CompoundGraphPlan<N extends LayoutNode> {
  graph: LayoutGraph;
  read(result: LayoutGraph): ElkLayoutResult<N>;
}

/**
 * The compound graph of a diagram (collapsed groups folded into fixed-size
 * leaves, edges remapped to their visible endpoints and deduped) and the reader
 * of the engine's result. Pure; the caller runs the engine in between.
 */
export function planCompoundLayout<N extends LayoutNode>(serviceNodes: readonly N[], edges: readonly LayoutEdge[], membership: Readonly<Membership>, opts: LayoutOptions = {}): CompoundGraphPlan<N> {
  const {
    direction = "TB", geometry, spacing = 1,
    groupsInteractive = false, groups = [],
    collapsed = new Set<string>(),
  } = opts;
  const geom = geomOf(geometry);
  const { nodeW, nodeH } = geom;

  const groupById = new Map(groups.map(g => [g.id, g]));
  const isCollapsed = (id: string) => collapsed && collapsed.has(id);

  // Walk a group's ancestor chain and return the OUTERMOST collapsed group that
  // contains it (or null). A group/service inside a collapsed container is
  // hidden and represented by that collapsed ancestor.
  const outerCollapsedAncestorOfGroup = (gid: string): string | null => {
    let found: string | null = null, cur = groupById.get(gid);
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      if (isCollapsed(cur.id)) found = cur.id;
      cur = cur.parent ? groupById.get(cur.parent) : undefined;
    }
    return found;
  };
  // The visible representative of a node id: if it (or an ancestor group) is
  // collapsed, the outermost collapsed ancestor; else the id itself.
  const visibleServiceId = (sid: string): string => {
    const p = own(membership, sid);
    const c = p ? outerCollapsedAncestorOfGroup(p) : null;
    return c || sid;
  };
  // A group is RENDERED if none of its ancestors is collapsed (it may itself be
  // collapsed — then it's drawn as a small leaf box).
  const groupRendered = (gid: string) => {
    const g0 = groupById.get(gid);
    let cur = g0 ? (g0.parent ? groupById.get(g0.parent) : undefined) : undefined;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) { seen.add(cur.id); if (isCollapsed(cur.id)) return false; cur = cur.parent ? groupById.get(cur.parent) : undefined; }
    return true;
  };
  const svcRendered = (sid: string) => {
    const p = own(membership, sid);
    return !p || !outerCollapsedAncestorOfGroup(p);
  };

  const childrenGroups = new Map<string, string[]>(groups.map(g => [g.id, []]));
  const rootGroupIds: string[] = [];
  for (const grp of groups) {
    const siblings = grp.parent ? childrenGroups.get(grp.parent) : undefined;
    if (grp.parent && siblings && grp.parent !== grp.id) siblings.push(grp.id);
    else rootGroupIds.push(grp.id);
  }
  const svcByGroup = new Map<string, N[]>(groups.map(gp => [gp.id, []]));
  const rootServices: N[] = [];
  for (const n of serviceNodes) {
    const p = own(membership, n.id);
    const members = p ? svcByGroup.get(p) : undefined;
    if (p && members) members.push(n);
    else rootServices.push(n);
  }

  const spacingBase = { betweenLayers: geom.elkBetweenLayers, nodeNode: geom.elkNodeNode };
  // A name drawn below the node is an outside label: ELK keeps room for it
  // (node margins) while edges still end on the node itself.
  const svcElk = (n: N): LayoutGraphNode => n.label
    ? { id: n.id, width: n.width ?? nodeW, height: n.height ?? nodeH, labels: [{ text: n.id, width: n.label.width, height: n.label.height }], layoutOptions: { "elk.nodeLabels.placement": n.label.placement ?? "OUTSIDE V_BOTTOM H_CENTER" } }
    : { id: n.id, width: n.width ?? nodeW, height: n.height ?? nodeH };
  // A collapsed group is a fixed-size leaf (no children); an expanded group
  // nests its still-visible services + subgroups.
  // Collapsed box sized to fit the compact header (icon + label + fold button)
  // without clipping; a touch narrower than a full node, comfortably tall.
  const COLLAPSED_W = Math.max(230, nodeW), COLLAPSED_H = 56;
  const groupElk = (id: string): LayoutGraphNode => {
    if (isCollapsed(id)) return { id, width: COLLAPSED_W, height: COLLAPSED_H };
    return {
      id,
      layoutOptions: { "elk.padding": elkGroupPadding(geom), ...elkSpacing(spacing, spacingBase) },
      children: [...(svcByGroup.get(id) || []).map(svcElk), ...(childrenGroups.get(id) || []).map(groupElk)],
    };
  };

  // Edges: remap each endpoint to its visible representative, drop self-loops
  // (both ends collapse into the same box), and dedupe.
  const seenEdge = new Set<string>();
  const elkEdges: LayoutGraphEdge[] = [];
  for (const e of edges) {
    const s = visibleServiceId(e.source), t = visibleServiceId(e.target);
    // A self-loop the author drew stays (ELK routes it); one made by folding both ends into a collapsed group goes.
    if (s === t && (s !== e.source || t !== e.target)) continue;
    const key = `${s}->${t}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    elkEdges.push({ id: e.id, sources: [s], targets: [t], ...(e.label ? { labels: [{ text: e.id, ...e.label }] } : {}) });
  }

  const graph: LayoutGraph = {
    id: "root",
    layoutOptions: elkGraphOptions(direction, spacing, spacingBase),
    children: [...rootGroupIds.map(groupElk), ...rootServices.map(svcElk)],
    edges: elkEdges,
  };

  const read = (res: LayoutGraph): ElkLayoutResult<N> => {
    const abs = new Map<string, Box>();
    const walk = (node: LayoutGraphNode, ox: number, oy: number) => {
      for (const c of (node.children || [])) {
        const x = ox + (c.x || 0), y = oy + (c.y || 0);
        abs.set(c.id, { x, y, w: c.width || 0, h: c.height || 0 });
        if (c.children && c.children.length) walk(c, x, y);
      }
    };
    walk(res, 0, 0);

    const groupNodes: GroupLayoutNode[] = [...groups]
      .filter(gp => abs.has(gp.id) && groupRendered(gp.id))
      .sort((a, b) => groupDepth(a.id, groupById) - groupDepth(b.id, groupById))
      .map(gp => {
        const b = abs.get(gp.id) as Box; // filtered on abs.has above
        const variant = resolveVariant(gp.variant);
        const depth = groupDepth(gp.id, groupById);
        const col = isCollapsed(gp.id);
        return {
          id: gp.id, type: "group", position: { x: b.x, y: b.y },
          data: { label: gp.label, variant: variantKey(gp.variant), icon: gp.icon, pill: gp.pill, pillOverlay: gp.pillOverlay, pillSide: gp.pillSide, collapsed: col, collapsible: true },
          style: groupStyle(variant, b.w, b.h, depth),
          selectable: groupsInteractive, draggable: groupsInteractive,
        };
      });

    // Only place services that aren't hidden inside a collapsed group.
    const positioned: Positioned<N>[] = serviceNodes.filter(n => svcRendered(n.id)).map(n => {
      const b = abs.get(n.id);
      return b ? { ...n, position: { x: b.x, y: b.y } } : { ...n, position: { x: 0, y: 0 } };
    });

    const isH0 = direction !== "TB";
    // Source anchor (absolute) used to decide whether ELK's points are already
    // root-relative or need the LCA shift — see below.
    const srcAnchor = (id: string | undefined): XY | null => {
      if (id == null) return null;
      const b = abs.get(id); if (!b) return null;
      return isH0
        ? { x: b.x + (b.w || nodeW), y: b.y + (b.h || nodeH) / 2 }
        : { x: b.x + (b.w || nodeW) / 2, y: b.y + (b.h || nodeH) };
    };
    const d2 = (a: XY, b: XY) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

    const edgePaths: Record<string, XY[]> = dict();
    for (const e of (res.edges || [])) {
      const sec = e.sections && e.sections[0];
      if (!sec) continue;
      let pts: XY[] = [sec.startPoint, ...(sec.bendPoints || []), sec.endPoint];
      // elkjs returns an edge's points relative to EITHER the least-common-ancestor
      // container of its endpoints (≈0.9, and 0.11 for some same-container edges)
      // OR the graph root (0.11 with edgeCoords:ROOT). Which one varies by version
      // AND by edge, so a blanket shift double-offsets some edges and under-offsets
      // others. Decide per-edge: shift only if the shifted start lands CLOSER to the
      // source node's real anchor than the raw start does.
      const src = e.sources?.[0], tgt = e.targets?.[0];
      const lca = src && tgt ? lcaContainer(src, tgt, membership, groupById) : null;
      const o = (lca && abs.get(lca)) || { x: 0, y: 0 };
      if (o.x || o.y) {
        const anchor = srcAnchor(src);
        const raw = sec.startPoint;
        const shifted = { x: raw.x + o.x, y: raw.y + o.y };
        if (!anchor || d2(shifted, anchor) < d2(raw, anchor)) {
          pts = pts.map(p => ({ x: p.x + o.x, y: p.y + o.y }));
        }
      }
      edgePaths[e.id] = pts;
    }

    // Fallback for edges ELK didn't route (e.g. same-container short links): the
    // renderer's `routed` must exist, else CustomEdge falls back to React Flow's
    // sourceX/sourceY which can be stale after an async re-layout (edges + their
    // label pills land in the wrong place). Synthesize an absolute-coord segment
    // from the source's right/bottom edge to the target's left/top edge using the
    // laid-out node boxes we already have.
    const isH = isH0;
    for (const e of edges) {
      if (edgePaths[e.id]) continue;
      const sb = abs.get(visibleServiceId(e.source)) || abs.get(e.source);
      const tb = abs.get(visibleServiceId(e.target)) || abs.get(e.target);
      if (!sb || !tb) continue;
      const start = isH
        ? { x: sb.x + (sb.w || nodeW), y: sb.y + (sb.h || nodeH) / 2 }
        : { x: sb.x + (sb.w || nodeW) / 2, y: sb.y + (sb.h || nodeH) };
      const end = isH
        ? { x: tb.x, y: tb.y + (tb.h || nodeH) / 2 }
        : { x: tb.x + (tb.w || nodeW) / 2, y: tb.y };
      // simple orthogonal L (or straight if aligned) between the two edges
      const mid = isH ? (start.x + end.x) / 2 : (start.y + end.y) / 2;
      edgePaths[e.id] = isH
        ? [start, { x: mid, y: start.y }, { x: mid, y: end.y }, end]
        : [start, { x: start.x, y: mid }, { x: end.x, y: mid }, end];
    }

    return { nodes: [...groupNodes, ...positioned], edgePaths };
  };

  return { graph, read };
}

/** The style of a group overlay node. */
export type GroupStyle = { width: number; height: number; border: string; borderRadius: number; background: string; zIndex: number };

/** The group-overlay node style for a resolved variant + depth. */
export function groupStyle(variant: Pick<GroupVariant, "stroke" | "dashed">, w: number, h: number, depth = 0): GroupStyle {
  return {
    width: w, height: h,
    border: `2px ${variant.dashed ? "dashed" : "solid"} ${variant.stroke}`,
    borderRadius: 8,
    background: variant.stroke + "0F",
    zIndex: -10 + depth,
  };
}
