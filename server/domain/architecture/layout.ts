// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Layout for the .drawio path. "flow" delegates node/group placement and edge
// routing to the core's ELK compound layout (nested containers); "grid" packs an
// inventory without an engine (gridLayout.ts). Both return absolute coordinates;
// generateDrawio() nests the cells under their containers.
import { resolveGroupsAndMembership as coreResolveGroupsAndMembership } from "#core/index.ts";
import { DEFAULT_GEOMETRY } from "#core/index.ts";
import { elkLayout as coreElkLayout } from "#core/layout-engine.ts";
import type { Membership, ResolvedGroup } from "#core/index.ts";
import type { DrawioConnection, DrawioGroup, DrawioPoint, DrawioService } from "./drawio-xml.ts";
import { gridLayout, ICON } from "./gridLayout.ts";

interface Box { x: number; y: number; w: number; h: number }

/** A service of the .drawio auto-layout input (auto_generate_diagram). */
export type LayoutServiceInput = {
  id: string;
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
interface ElkNodeIn { id: string; type: string; position: { x: number; y: number }; data: Record<string, never> }
interface ElkEdgeIn { id: string; source: string; target: string }
interface ElkNodeOut { id: string; type?: string; position?: { x?: number; y?: number }; style?: { width?: number; height?: number } }
const resolveGroupsAndMembership: (services: readonly LayoutServiceInput[], declared: readonly LayoutGroupInput[] | undefined) => { groups: ResolvedGroup[]; membership: Membership } = coreResolveGroupsAndMembership;
const elkLayout: (nodes: ElkNodeIn[], edges: ElkEdgeIn[], membership: Membership, opts: { direction: string; geometry: typeof DEFAULT_GEOMETRY; groups: ResolvedGroup[] }) => Promise<{ nodes: ElkNodeOut[]; edgePaths: Record<string, DrawioPoint[]> }> = coreElkLayout;

// ELK nodes are the bare 48×48 icons; the gaps leave room for the name drawn below each one.
const ICON_GEOMETRY = { ...DEFAULT_GEOMETRY, nodeW: ICON, nodeH: ICON, elkNodeNode: 90, elkBetweenLayers: 150 };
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

  if (layout === "grid") {
    const g = gridLayout(services.map(s => s.id), groupsForLayout, membership);
    for (const [id, p] of g.services) svcPos.set(id, p);
    for (const [id, b] of g.groups) groupBox.set(id, b);
  } else {
    const serviceNodes: ElkNodeIn[] = services.map(s => ({ id: s.id, type: "aws", position: { x: 0, y: 0 }, data: {} }));
    const edges = connections
      .filter(c => ids.has(c.source) && ids.has(c.target))
      .map(c => ({ id: c.id, source: c.source, target: c.target }));
    const { nodes, edgePaths } = await elkLayout(serviceNodes, edges, membership, { direction, geometry: ICON_GEOMETRY, groups: groupsForLayout });
    for (const n of nodes) {
      const x = Math.round(n.position?.x || 0), y = Math.round(n.position?.y || 0);
      if (n.type === "group") groupBox.set(n.id, { x, y, w: Math.round(n.style?.width || 0), h: Math.round(n.style?.height || 0) });
      else svcPos.set(n.id, { x, y });
    }
    // ELK's orthogonal route; draw.io gets the bends only (it anchors the ends on the icons).
    for (const [id, pts] of Object.entries(edgePaths)) paths[id] = pts.slice(1, -1).map(p => ({ x: Math.round(p.x + OFFSET_X), y: Math.round(p.y + OFFSET_Y) }));
  }

  const variantOf = new Map(groupsForLayout.map(g => [g.id, g]));
  const groups: DrawioGroup[] = [...groupBox].map(([id, b]) => {
    const g = variantOf.get(id);
    return { id, type: g?.variant || "group", label: g?.label as DrawioGroup["label"], x: b.x + OFFSET_X, y: b.y + OFFSET_Y, w: b.w, h: b.h, parentId: g?.parent };
  });
  const positioned = services.map(s => {
    const p = svcPos.get(s.id) || { x: 0, y: 0 };
    return { ...s, x: p.x + OFFSET_X, y: p.y + OFFSET_Y, parentId: membership[s.id] && groupBox.has(membership[s.id]!) ? membership[s.id] : undefined };
  });
  return { services: positioned, connections: connections.map(c => (paths[c.id]?.length ? { ...c, points: paths[c.id] } : c)), groups };
}
