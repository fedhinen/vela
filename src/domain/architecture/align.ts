// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Tidy an ELK layout the way a person would in draw.io: icons that are almost
// on one axis go onto it, everything sits on a 10 px grid, containers grow to
// keep their contents and padding, and neighbouring containers (side by side,
// or stacked) share their top/bottom (left/right) edges. Routes follow the
// icons they end on. Pure; mutates the maps it is given.

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface AlignInput {
  icon: number;
  /** Service id → icon top-left. */
  services: Map<string, Pt>;
  /** Service id → the box of its name, relative to the icon's top-left. */
  names: ReadonlyMap<string, Box>;
  /** Group id → box. */
  groups: Map<string, Box>;
  /** Service or group id → its container id. */
  parentOf: ReadonlyMap<string, string | undefined>;
  pad: number;
  padTop: number;
  /** Connection id → route (absolute), with its two ends. */
  routes: Record<string, Pt[]>;
  ends: ReadonlyMap<string, { source: string; target: string }>;
}

/** Icons whose centres are at most this far off a shared axis are put on it. */
export const SNAP = 24;
const STEP = 10;
const down = (v: number) => Math.floor(v / STEP) * STEP;
const near = (v: number) => Math.round(v / STEP) * STEP;

export function align(a: AlignInput): void {
  const before = new Map([...a.services].map(([id, p]) => [id, { ...p }]));
  // Twice: the first pass rounds to the grid, which can leave two rows one SNAP apart.
  for (const axis of ["x", "y", "x", "y"] as const) snapAxis(a.services, axis);
  fitGroups(a);
  equalizeSiblings(a);
  for (const [id, pts] of Object.entries(a.routes)) {
    const e = a.ends.get(id);
    if (!e || pts.length < 2) continue;
    a.routes[id] = straight(a, before, pts, e) ?? followEnds(pts, delta(before, a.services, e.source), delta(before, a.services, e.target));
  }
}

/** A straight two-point route between icons that still face each other: through the middle of their overlap. */
function straight(a: AlignInput, before: ReadonlyMap<string, Pt>, pts: readonly Pt[], e: { source: string; target: string }): Pt[] | undefined {
  const s = a.services.get(e.source), t = a.services.get(e.target);
  if (pts.length !== 2 || !s || !t) return undefined;
  const [p, q] = pts;
  const across = p.y === q.y ? "y" : p.x === q.x ? "x" : undefined;
  if (!across) return undefined;
  const lo = Math.max(s[across], t[across]), hi = Math.min(s[across], t[across]) + a.icon;
  if (lo > hi) return undefined;
  const v = Math.round((lo + hi) / 2), along = across === "y" ? "x" : "y";
  const end = (pt: Pt, id: string): Pt => {
    const d = delta(before, a.services, id)[along];
    return across === "y" ? { x: pt.x + d, y: v } : { x: v, y: pt.y + d };
  };
  return [end(p, e.source), end(q, e.target)];
}

const delta = (from: ReadonlyMap<string, Pt>, to: ReadonlyMap<string, Pt>, id: string): Pt => {
  const f = from.get(id), t = to.get(id);
  return f && t ? { x: t.x - f.x, y: t.y - f.y } : { x: 0, y: 0 };
};

/** Cluster the icons' coordinates on one axis (each cluster spans ≤ SNAP) and move each cluster onto its median, on the grid. */
function snapAxis(services: Map<string, Pt>, axis: "x" | "y"): void {
  const sorted = [...services].sort((p, q) => p[1][axis] - q[1][axis]);
  let cluster: Array<[string, Pt]> = [];
  const flush = () => {
    if (!cluster.length) return;
    const v = near(cluster[Math.floor((cluster.length - 1) / 2)][1][axis]);
    for (const [, p] of cluster) p[axis] = v;
    cluster = [];
  };
  for (const s of sorted) {
    if (cluster.length && s[1][axis] - cluster[0][1][axis] > SNAP) flush();
    cluster.push(s);
  }
  flush();
}

/** Ids of a group's direct members. */
function membersOf(a: AlignInput, g: string): { svcs: string[]; groups: string[] } {
  const svcs: string[] = [], groups: string[] = [];
  for (const [id, p] of a.parentOf) if (p === g) (a.groups.has(id) ? groups : a.services.has(id) ? svcs : []).push(id);
  return { svcs, groups };
}

const depth = (a: AlignInput, id: string): number => {
  let d = 0;
  for (let p = a.parentOf.get(id), seen = new Set<string>(); p && !seen.has(p); p = a.parentOf.get(p)) { seen.add(p); d++; }
  return d;
};

/** Grow every group (deepest first) to hold its members plus padding; snap boxes outward to the grid. */
function fitGroups(a: AlignInput): void {
  const order = [...a.groups.keys()].sort((p, q) => depth(a, q) - depth(a, p));
  for (const g of order) {
    const b = a.groups.get(g)!;
    const { svcs, groups } = membersOf(a, g);
    let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
    const take = (r: Box) => {
      x0 = Math.min(x0, r.x - a.pad); y0 = Math.min(y0, r.y - a.padTop);
      x1 = Math.max(x1, r.x + r.w + a.pad); y1 = Math.max(y1, r.y + r.h + a.pad);
    };
    for (const s of svcs) {
      const p = a.services.get(s)!, n = a.names.get(s);
      take({ x: p.x, y: p.y, w: a.icon, h: a.icon });
      if (n) take({ x: p.x + n.x, y: p.y + n.y, w: n.w, h: n.h });
    }
    for (const c of groups) take(a.groups.get(c)!);
    x0 = down(x0); y0 = down(y0);
    a.groups.set(g, { x: x0, y: y0, w: Math.ceil((x1 - x0) / STEP) * STEP, h: Math.ceil((y1 - y0) / STEP) * STEP });
  }
}

const overlapX = (p: Box, q: Box) => p.x < q.x + q.w && q.x < p.x + p.w;
const overlapY = (p: Box, q: Box) => p.y < q.y + q.h && q.y < p.y + p.h;
const hits = (p: Box, q: Box) => overlapX(p, q) && overlapY(p, q);

/**
 * Siblings side by side share their top and bottom; stacked siblings their
 * left and right. A box only grows, and only when it then hits no sibling
 * (else it grows toward its free side only); the parents are refitted afterwards.
 */
function equalizeSiblings(a: AlignInput): void {
  const byParent = new Map<string | undefined, string[]>();
  for (const g of a.groups.keys()) {
    const p = a.parentOf.get(g);
    (byParent.get(p) ?? byParent.set(p, []).get(p)!).push(g);
  }
  // Deepest siblings first, so a refit parent is equalized with its own siblings after.
  const sets = [...byParent.values()].filter(s => s.length > 1).sort((p, q) => depth(a, q[0]) - depth(a, p[0]));
  for (const sibs of sets) {
    for (const [along, cross] of [["y", "h"], ["x", "w"]] as const) {
      const touching = along === "y" ? overlapY : overlapX;
      for (const band of bands(sibs.map(id => [id, a.groups.get(id)!] as const), touching)) {
        if (band.length < 2) continue;
        const lo = Math.min(...band.map(([, b]) => b[along])), hi = Math.max(...band.map(([, b]) => b[along] + b[cross]));
        for (const [id, b] of band) {
          // Whole band, else only toward the free side (a box in a stacked column stretches to the column's ends).
          const end = b[along] + b[cross];
          const tries = [{ ...b, [along]: lo, [cross]: hi - lo }, { ...b, [along]: lo, [cross]: end - lo }, { ...b, [cross]: hi - b[along] }];
          const fit = tries.find(t => !sibs.some(o => o !== id && hits(t, a.groups.get(o)!)));
          if (fit) a.groups.set(id, fit);
        }
      }
    }
    fitGroups(a);
  }
}

/** Boxes connected by `touching` (transitively), as groups. */
function bands(boxes: ReadonlyArray<readonly [string, Box]>, touching: (p: Box, q: Box) => boolean): Array<Array<readonly [string, Box]>> {
  const out: Array<Array<readonly [string, Box]>> = [];
  const left = [...boxes];
  while (left.length) {
    const band = [left.shift()!];
    for (let i = 0; i < band.length; i++) for (let j = left.length - 1; j >= 0; j--) if (touching(band[i][1], left[j][1])) band.push(...left.splice(j, 1));
    out.push(band);
  }
  return out;
}

/**
 * Move a route's ends with their icons and keep it orthogonal: the point next
 * to a moved end slides along with it on the axis of their segment. A
 * two-point route that is no longer straight gets a jog in its middle.
 */
export function followEnds(route: readonly Pt[], ds: Pt, dt: Pt): Pt[] {
  let pts = route.map(p => ({ ...p }));
  const move = (i: number, j: number, d: Pt) => {
    if (!d.x && !d.y) return;
    const horizontal = pts[i].y === pts[j].y;
    pts[i] = { x: pts[i].x + d.x, y: pts[i].y + d.y };
    if (pts.length > 2) pts[j] = horizontal ? { ...pts[j], y: pts[i].y } : { ...pts[j], x: pts[i].x };
  };
  move(0, 1, ds);
  move(pts.length - 1, pts.length - 2, dt);
  if (pts.length === 2 && pts[0].x !== pts[1].x && pts[0].y !== pts[1].y) {
    const [s, t] = pts;
    const horizontal = Math.abs(t.x - s.x) >= Math.abs(t.y - s.y);
    const m = horizontal ? (s.x + t.x) / 2 : (s.y + t.y) / 2;
    pts = horizontal ? [s, { x: m, y: s.y }, { x: m, y: t.y }, t] : [s, { x: s.x, y: m }, { x: t.x, y: m }, t];
  }
  // Drop repeated points and corners that are no longer corners.
  return pts.filter((p, i) => {
    const prev = pts[i - 1], next = pts[i + 1];
    if (prev && prev.x === p.x && prev.y === p.y) return false;
    return !(prev && next && ((prev.x === p.x && p.x === next.x) || (prev.y === p.y && p.y === next.y)));
  });
}
