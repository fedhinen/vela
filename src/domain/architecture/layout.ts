// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Layout for the .drawio path. "flow" delegates node/group placement and edge
// routing to the ELK compound layout (domain/layout) (nested containers); "grid" packs an
// inventory without an engine (gridLayout.ts). Both return absolute coordinates;
// generateDrawio() nests the cells under their containers.
import { resolveGroupsAndMembership as coreResolveGroupsAndMembership } from "#domain/layout/membership.ts";
import { DEFAULT_GEOMETRY } from "#domain/layout/geometry.ts";
import { elkLayout as coreElkLayout } from "#domain/layout/engines/index.ts";
import type { Membership, ResolvedGroup } from "#domain/layout/membership.ts";
import type { DrawioConnection, DrawioGroup, DrawioPoint, DrawioService } from "./drawio-xml.ts";
import { gridLayout, ICON, CELL_W, CELL_H, GAP } from "./gridLayout.ts";
import { align } from "./align.ts";

interface Box { x: number; y: number; w: number; h: number }

/** A service of the .drawio auto-layout input (auto_generate_diagram). */
export type LayoutServiceInput = {
  id: string;
  provider?: string;
  service: string;
  shape?: string;
  category?: string;
  label?: string;
  parentId?: string;
  subnet?: "public" | "private";
  external?: boolean;
  isApi?: boolean;
};
export type LayoutConnectionInput = {
  id: string;
  source: string;
  target: string;
  label?: string;
  type?: string;
  dashed?: boolean;
};
export type LayoutGroupInput = {
  id: string;
  label: string;
  parent?: string;
  variant?: string;
};
export interface LayoutInput {
  services: readonly LayoutServiceInput[];
  connections: readonly LayoutConnectionInput[];
  region?: string;
  groups?: readonly LayoutGroupInput[];
  /** ELK flow direction: LR = left→right (default, landscape), TB = top→bottom. Flow only. */
  direction?: "LR" | "TB";
  /** flow = ELK layered by the connections (default); grid = inventory packing, connections move nothing. */
  layout?: "flow" | "grid";
}
/** What generateDrawio() needs, in absolute coordinates (services = icon top-left). */
export interface DrawioLayout {
  services: Array<LayoutServiceInput & DrawioService>;
  connections: Array<LayoutConnectionInput & Pick<DrawioConnection, "points">>;
  groups: DrawioGroup[];
}

// Shapes exchanged with the shared core (typed here at the boundary).
interface ElkNodeIn { id: string; type: string; position: { x: number; y: number }; data: Record<string, never>; label?: { width: number; height: number; placement?: string } }
interface ElkEdgeIn { id: string; source: string; target: string }
interface ElkNodeOut { id: string; type?: string; position?: { x?: number; y?: number }; style?: { width?: number; height?: number } }
const resolveGroupsAndMembership: (services: readonly LayoutServiceInput[], declared: readonly LayoutGroupInput[] | undefined) => { groups: ResolvedGroup[]; membership: Membership } = coreResolveGroupsAndMembership;
const elkLayout: (nodes: ElkNodeIn[], edges: ElkEdgeIn[], membership: Membership, opts: { direction: string; geometry: typeof DEFAULT_GEOMETRY; groups: ResolvedGroup[] }) => Promise<{ nodes: ElkNodeOut[]; edgePaths: Record<string, DrawioPoint[]> }> = coreElkLayout;

// ELK nodes are the bare 48×48 icons with their name as an outside label (ELK
// keeps room for it), so the gaps only separate the boxes. Measured with
// scripts/score-layouts.ts: tighter than this and labels start to touch.
const ICON_GEOMETRY = { ...DEFAULT_GEOMETRY, nodeW: ICON, nodeH: ICON, elkNodeNode: 30, elkBetweenLayers: 60, elkGroupPad: 24, elkGroupPadTop: 48 };
// The name drawn below an icon (service, then the italic label): 11px Helvetica.
const NAME_CHAR_W = 6.2, NAME_LINE_H = 14;
function nameBox(s: LayoutServiceInput): { width: number; height: number } {
  const lines = [s.service, s.label].filter((l): l is string => !!l);
  return { width: Math.ceil(Math.max(ICON, ...lines.map(l => l.length * NAME_CHAR_W))), height: lines.length * NAME_LINE_H + 4 };
}

// Room for the title block above the content.
const OFFSET_X = 50, OFFSET_Y = 140;

export async function computeLayout(spec: LayoutInput): Promise<DrawioLayout> {
  const { services, connections, region = "us-east-1", groups: declaredGroups, direction = "LR", layout = "flow" } = spec;

  // Resolve containers + membership with the shared resolver: explicit groups[]
  // + parentId, or the classic AWS Cloud → VPC → subnet tree from `subnet`.
  // Users and external actors stay outside every container; the layout places
  // them next to what they connect to.
  const isActor = (s: LayoutServiceInput) => s.external || s.id === "users";
  const { groups: resolvedGroups, membership } = resolveGroupsAndMembership(services.filter(s => !isActor(s)), declaredGroups);

  // Synthesize a "region" band inside aws-cloud only in the implicit (subnet)
  // path, to preserve the classic look; when the author declares their own
  // groups we honour their hierarchy verbatim.
  let groupsForLayout: ResolvedGroup[] = resolvedGroups;
  const hasCloud = resolvedGroups.some(g => g.id === "aws-cloud");
  const wantsRegion = !declaredGroups?.length && hasCloud;
  if (wantsRegion) {
    // Insert a region between aws-cloud and its children (re-parent the VPC/etc).
    groupsForLayout = resolvedGroups.map(g =>
      g.id === "aws-cloud" ? g
        : g.parent === "aws-cloud" ? { ...g, parent: "region" } : g);
    const cloudIdx = groupsForLayout.findIndex(g => g.id === "aws-cloud");
    groupsForLayout.splice(cloudIdx + 1, 0, { id: "region", label: region, parent: "aws-cloud", variant: "region" });
    // Any service that mapped directly to aws-cloud now maps to region.
    for (const k of Object.keys(membership)) if (membership[k] === "aws-cloud") membership[k] = "region";
  }

  const svcPos = new Map<string, DrawioPoint>();
  const groupBox = new Map<string, Box>();      // parents before children
  const paths: Record<string, DrawioPoint[]> = {};
  const ids = new Set(services.map(s => s.id));

  // Grid: a fan-out to many resources of one container becomes one line to the container.
  const lines = layout === "grid" ? groupFanOuts(connections, services, membership) : connections;
  if (layout === "grid") {
    const g = gridLayout(services.map(s => s.id), groupsForLayout, membership, lines);
    for (const [id, p] of g.services) svcPos.set(id, p);
    for (const [id, b] of g.groups) groupBox.set(id, b);
    for (const c of lines) {
      const pts = gutterRoute(c.source, c.target, svcPos, groupBox);
      if (pts) paths[c.id] = pts.map(p => ({ x: p.x + OFFSET_X, y: p.y + OFFSET_Y }));
    }
  } else {
    const serviceNodes: ElkNodeIn[] = services.map(s => ({ id: s.id, type: "aws", position: { x: 0, y: 0 }, data: {}, label: { ...nameBox(s), ...(direction === "TB" ? { placement: "OUTSIDE V_CENTER H_RIGHT" } : {}) } }));
    const edges = connections
      .filter(c => ids.has(c.source) && ids.has(c.target))
      .map(c => ({ id: c.id, source: c.source, target: c.target }));
    const opts = { direction, geometry: ICON_GEOMETRY, groups: groupsForLayout };
    let { nodes, edgePaths } = await elkLayout(serviceNodes, edges, membership, opts);
    // A connection between two containers that also talk the other way closes a
    // cycle ELK breaks by looping that arrow around everything. Lay those out
    // reversed (a short forward route) and turn the route back; keep the shorter.
    const along = (id: string) => { const n = nodes.find(m => m.id === id)?.position; return (direction === "TB" ? n?.y : n?.x) ?? 0; };
    const back = new Set(edges.filter(e => along(e.target) < along(e.source)).map(e => e.id));
    if (back.size) {
      const second = await elkLayout(serviceNodes, edges.map(e => (back.has(e.id) ? { ...e, source: e.target, target: e.source } : e)), membership, opts);
      for (const id of back) second.edgePaths[id]?.reverse();
      if (pathLength(second.edgePaths) < pathLength(edgePaths)) ({ nodes, edgePaths } = second);
    }
    for (const n of nodes) {
      const x = Math.round(n.position?.x || 0), y = Math.round(n.position?.y || 0);
      if (n.type === "group") groupBox.set(n.id, { x, y, w: Math.round(n.style?.width || 0), h: Math.round(n.style?.height || 0) });
      else svcPos.set(n.id, { x, y });
    }
    // Icons onto shared axes, containers fitted and evened out; routes follow.
    const names = new Map(services.map(s => {
      const n = nameBox(s);
      return [s.id, direction === "TB" ? { x: ICON + 4, y: (ICON - n.height) / 2, w: n.width, h: n.height } : { x: (ICON - n.width) / 2, y: ICON + 2, w: n.width, h: n.height }];
    }));
    const parentOf = new Map<string, string | undefined>([
      ...services.map(s => [s.id, membership[s.id]] as const),
      ...groupsForLayout.map(g => [g.id, g.parent] as const),
    ]);
    align({ icon: ICON, services: svcPos, names, groups: groupBox, parentOf, pad: ICON_GEOMETRY.elkGroupPad, padTop: ICON_GEOMETRY.elkGroupPadTop, routes: edgePaths, ends: new Map(edges.map(e => [e.id, e])) });
    // ELK's orthogonal route, ends included: pinned as exit/entry ratios on the
    // icons so draw.io draws ELK's route instead of re-anchoring the ends.
    for (const [id, pts] of Object.entries(edgePaths)) paths[id] = pts.map(p => ({ x: Math.round(p.x + OFFSET_X), y: Math.round(p.y + OFFSET_Y) }));
  }

  const variantOf = new Map(groupsForLayout.map(g => [g.id, g]));
  const groups: DrawioGroup[] = [...groupBox].map(([id, b]) => {
    const g = variantOf.get(id);
    return { id, type: g?.variant || "group", label: g?.label as DrawioGroup["label"], x: b.x + OFFSET_X, y: b.y + OFFSET_Y, w: b.w, h: b.h, parentId: g?.parent };
  });
  const positioned = services.map(s => {
    const p = svcPos.get(s.id) || { x: 0, y: 0 };
    // Top→bottom: edges leave through the bottom, so the name goes to the right.
    return { ...s, x: p.x + OFFSET_X, y: p.y + OFFSET_Y, labelRight: layout === "flow" && direction === "TB", parentId: membership[s.id] && groupBox.has(membership[s.id]!) ? membership[s.id] : undefined };
  });
  const at = new Map(positioned.map(s => [s.id, s]));
  const ratio = (v: number, from: number) => Math.min(1, Math.max(0, Math.round(((v - from) / ICON) * 1000) / 1000));
  const connectionsOut = lines.map(c => {
    const pts = paths[c.id];
    if (!pts?.length) return c;
    if (layout === "grid") return { ...c, points: pts, exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0 };
    const s = at.get(c.source), t = at.get(c.target), a = pts[0], b = pts[pts.length - 1];
    if (!s || !t || pts.length < 2) return { ...c, points: pts.slice(1, -1) };
    return { ...c, points: pts.slice(1, -1), exitX: ratio(a.x, s.x), exitY: ratio(a.y, s.y), entryX: ratio(b.x, t.x), entryY: ratio(b.y, t.y) };
  });
  return { services: positioned, connections: connectionsOut, groups };
}

/** Total length of the routes (orthogonal, so |dx| + |dy| per segment). */
function pathLength(paths: Record<string, DrawioPoint[]>): number {
  return Object.values(paths).reduce((sum, pts) => sum + pts.slice(1).reduce((s, p, i) => s + Math.abs(p.x - pts[i].x) + Math.abs(p.y - pts[i].y), 0), 0);
}

/**
 * Grid route kept off the icons: out of the source's bottom into the gap
 * below its row, along that gap to the gap left of the target's column (or
 * of its container), up or down that gap to the gap above the target, then in
 * from the top. Ends that are containers use the gaps around the container.
 */
function gutterRoute(source: string, target: string, svc: ReadonlyMap<string, DrawioPoint>, box: ReadonlyMap<string, Box>): DrawioPoint[] | undefined {
  const s = svc.get(source), t = svc.get(target), sb = box.get(source), tb = box.get(target);
  const from = s ? { x: s.x + ICON / 2, below: s.y + CELL_H - 15 } : sb ? { x: sb.x + sb.w / 2, below: sb.y + sb.h + GAP / 2 } : undefined;
  const to = t ? { x: t.x + ICON / 2, left: t.x - (CELL_W - ICON) / 2, above: t.y - 15 } : tb ? { x: tb.x + tb.w / 2, left: tb.x - GAP / 2, above: tb.y - GAP / 2 } : undefined;
  if (!from || !to) return undefined;
  return [{ x: from.x, y: from.below }, { x: to.left, y: from.below }, { x: to.left, y: to.above }, { x: to.x, y: to.above }].map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
}

/** At or above this many lines from one end to resources of a single container, draw one line to the container. */
export const FAN_OUT = 8;

/**
 * Replace each fan-out (one source, same type, ≥ FAN_OUT targets in one
 * container) by a single line to that container labelled with the count; then
 * the same for fan-ins. A container is never linked to something inside it.
 */
export function groupFanOuts<C extends LayoutConnectionInput>(connections: readonly C[], services: readonly LayoutServiceInput[], membership: Readonly<Record<string, string | undefined>>): C[] {
  const shape = new Map(services.map(s => [s.id, s.shape]));
  const pass = (list: readonly C[], end: "source" | "target"): C[] => {
    const other = end === "source" ? "target" : "source";
    const buckets = new Map<string, C[]>();
    for (const c of list) {
      const g = membership[c[other]];
      if (!g || membership[c[end]] === g || c[end] === g) continue;
      const k = `${c[end]}|${c.type ?? ""}|${g}`;
      (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(c);
    }
    const drop = new Set<C>();
    const added: C[] = [];
    for (const [k, cs] of buckets) {
      if (cs.length < FAN_OUT) continue;
      cs.forEach(c => drop.add(c));
      const g = k.slice(k.lastIndexOf("|") + 1);
      const shapes = new Set(cs.map(c => shape.get(c[other])));
      const what = shapes.size === 1 ? ` ${[...shapes][0] ?? ""}` : "";
      added.push({ ...cs[0], id: `${cs[0].id}-x${cs.length}`, [other]: g, label: `${cs.length} ×${what}`.trim() });
    }
    return [...list.filter(c => !drop.has(c)), ...added];
  };
  return pass(pass(connections, "source"), "target");
}
