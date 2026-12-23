// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Layout quality of a written .drawio page, read from its cells as draw.io will
// draw them. Hard rules must be 0; soft metrics are "lower is better" and are
// compared against a stored baseline (test/fixtures/scenarios/baseline.json).
//
// Edges use orthogonalEdgeStyle. A floating end (no exitX/entryX) is modelled
// as draw.io routes it: straight out of the side facing the next point when
// that point is within the node's span, else with one extra corner (a "jog").
import { findAll, parseXml } from './xml.ts';

interface Box { x: number; y: number; w: number; h: number }
interface Pt { x: number; y: number }
export interface Score {
  // hard rules
  overlaps: number;       // node/label boxes that intersect
  edgeThroughNode: number; // edge segments crossing a node that is not their end
  edgeThroughLabel: number; // edges crossing a node's name (its own included)
  outsideParent: number;  // nodes or groups sticking out of their container
  diagonals: number;      // waypoint-to-waypoint segments that are not axis-aligned
  // soft metrics
  crossings: number;
  bends: number;          // corners, jogs included
  jogs: number;           // corners draw.io adds at floating ends
  length: number;         // total edge length (px)
  area: number;           // content bounding box (px²)
  areaPerNode: number;
  aspect: number;         // long side / short side
  nearMisses: number;     // icon pairs whose centres are 1–20 px off a shared axis
  uneven: number;         // containers whose neighbours reach further and leave a ragged edge
}

const SKIP = /^(title|subtitle|legend|type-legend|users-container)/;
const num = (v: string | undefined) => (v === undefined ? 0 : Number(v));
const styleOf = (s: string) => Object.fromEntries(s.split(';').filter(Boolean).map(kv => { const i = kv.indexOf('='); return i < 0 ? [kv, '1'] : [kv.slice(0, i), kv.slice(i + 1)]; }));
const hit = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w - pad && b.x < a.x + a.w - pad && a.y < b.y + b.h - pad && b.y < a.y + a.h - pad;
const plain = (v: string) => v.replace(/<(br|div)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');

/** Score the first page (or the page named `page`) of a .drawio document. */
export function scoreDrawio(xml: string, page?: string): Score {
  const diagrams = findAll(parseXml(xml), 'diagram');
  const d = page ? diagrams.find(x => x.attrs.name === page)! : diagrams[0];
  const cells = findAll(d, 'mxCell').filter(c => c.attrs.vertex || c.attrs.edge);
  const byId = new Map(cells.map(c => [c.attrs.id, c]));
  const geo = (c: (typeof cells)[number]) => c.children.find(g => g.name === 'mxGeometry');

  // Absolute boxes: vertex geometry is relative to its parent vertex.
  const abs = new Map<string, Box>();
  const absOf = (id: string): Box | undefined => {
    if (abs.has(id)) return abs.get(id);
    const c = byId.get(id);
    if (!c || c.attrs.vertex !== '1') return undefined;
    const g = geo(c)?.attrs ?? {};
    const p = absOf(c.attrs.parent ?? '');
    const b = { x: num(g.x) + (p?.x ?? 0), y: num(g.y) + (p?.y ?? 0), w: num(g.width), h: num(g.height) };
    abs.set(id, b);
    return b;
  };

  const edges = cells.filter(c => c.attrs.edge === '1' && c.attrs.source && c.attrs.target);
  const ends = new Set(edges.flatMap(e => [e.attrs.source, e.attrs.target]));
  const vertices = cells.filter(c => c.attrs.vertex === '1' && !SKIP.test(c.attrs.id));
  const isGroup = (c: (typeof cells)[number]) => styleOf(c.attrs.style ?? '').container === '1';
  const groups = vertices.filter(isGroup);
  const nodes = vertices.filter(c => !isGroup(c) && (ends.has(c.attrs.id) || /resIcon=|resourceIcon/.test(c.attrs.style ?? '')));

  // Node box + the label drawn below it (AWS icons: verticalLabelPosition=bottom).
  const boxes = nodes.map(c => {
    const b = absOf(c.attrs.id)!;
    const st = styleOf(c.attrs.style ?? '');
    const out: Box[] = [b];
    const lines = c.attrs.value ? plain(c.attrs.value).split('\n').filter(Boolean) : [];
    const fs = Number(st.fontSize ?? 11);
    const w = lines.length ? Math.max(...lines.map(l => l.length * fs * 0.55)) : 0, h = lines.length * fs * 1.3;
    if (lines.length && st.labelPosition === 'right') out.push({ x: b.x + b.w + 4, y: b.y + b.h / 2 - h / 2, w, h });
    else if (lines.length && st.verticalLabelPosition === 'bottom') out.push({ x: b.x + b.w / 2 - w / 2, y: b.y + b.h + 2, w, h });
    return { id: c.attrs.id, parent: c.attrs.parent, icon: b, all: out };
  });

  let overlaps = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
    if (boxes[i].all.some(a => boxes[j].all.some(b => hit(a, b, 1)))) overlaps++;

  let outsideParent = 0;
  for (const c of [...nodes, ...groups]) {
    const p = byId.get(c.attrs.parent ?? '');
    if (!p || p.attrs.vertex !== '1') continue;
    const b = absOf(c.attrs.id)!, pb = absOf(p.attrs.id)!;
    if (b.x < pb.x - 0.5 || b.y < pb.y - 0.5 || b.x + b.w > pb.x + pb.w + 0.5 || b.y + b.h > pb.y + pb.h + 0.5) outsideParent++;
  }

  // Edge polylines.
  let jogs = 0, diagonals = 0;
  const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const paths = edges.map(e => {
    const st = styleOf(e.attrs.style ?? '');
    const s = absOf(e.attrs.source)!, t = absOf(e.attrs.target)!;
    const g = geo(e);
    const pts: Pt[] = (g?.children.find(a => a.name === 'Array')?.children ?? []).map(p => ({ x: num(p.attrs.x), y: num(p.attrs.y) }));
    for (let i = 1; i < pts.length; i++) if (pts[i].x !== pts[i - 1].x && pts[i].y !== pts[i - 1].y) diagonals++;
    const end = (b: Box, ex: string | undefined, ey: string | undefined, toward: Pt): Pt[] => {
      if (ex !== undefined && ey !== undefined) {
        const p = { x: b.x + Number(ex) * b.w, y: b.y + Number(ey) * b.h };
        // Ratios are rounded to 3 decimals: half a pixel is still a straight line.
        if (Math.abs(p.x - toward.x) > 0.5 && Math.abs(p.y - toward.y) > 0.5) { jogs++; return [p, { x: toward.x, y: p.y }]; }
        return [Math.abs(p.x - toward.x) <= 0.5 ? { x: toward.x, y: p.y } : { x: p.x, y: toward.y }];
      }
      if (toward.x >= b.x && toward.x <= b.x + b.w) return [{ x: toward.x, y: toward.y < b.y ? b.y : b.y + b.h }];
      if (toward.y >= b.y && toward.y <= b.y + b.h) return [{ x: toward.x < b.x ? b.x : b.x + b.w, y: toward.y }];
      jogs++;
      const c = center(b);
      return [c, { x: toward.x, y: c.y }];
    };
    // With no waypoints, a pinned end is what the other end heads for.
    const pin = (b: Box, x?: string, y?: string) => (x !== undefined && y !== undefined ? { x: b.x + Number(x) * b.w, y: b.y + Number(y) * b.h } : undefined);
    const first = pts[0] ?? pin(t, st.entryX, st.entryY) ?? center(t), last = pts[pts.length - 1] ?? pin(s, st.exitX, st.exitY) ?? center(s);
    const head = end(s, st.exitX, st.exitY, first);
    const tail = end(t, st.entryX, st.entryY, last).reverse();
    return { id: e.attrs.id, s: e.attrs.source, t: e.attrs.target, line: [...head, ...pts, ...tail] };
  });

  const segs = (line: Pt[]) => line.slice(1).map((p, i) => [line[i], p] as const);
  let bends = jogs, length = 0, edgeThroughNode = 0, edgeThroughLabel = 0;
  for (const p of paths) {
    for (const [a, b] of segs(p.line)) length += Math.hypot(b.x - a.x, b.y - a.y);
    for (let i = 1; i < p.line.length - 1; i++) {
      const [a, b, c] = [p.line[i - 1], p.line[i], p.line[i + 1]];
      if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) !== 0) bends++;
    }
    for (const n of boxes) {
      if (n.id === p.s || n.id === p.t) continue;
      const inner = { x: n.icon.x + 2, y: n.icon.y + 2, w: n.icon.w - 4, h: n.icon.h - 4 };
      if (segs(p.line).some(([a, b]) => segHitsBox(a, b, inner))) edgeThroughNode++;
    }
    for (const n of boxes) for (const l of n.all.slice(1)) {
      const inner = { x: l.x + 2, y: l.y + 2, w: l.w - 4, h: l.h - 4 };
      if (segs(p.line).some(([a, b]) => segHitsBox(a, b, inner))) edgeThroughLabel++;
    }
  }

  let crossings = 0;
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++)
    for (const [a, b] of segs(paths[i].line)) for (const [c, d] of segs(paths[j].line)) if (properCross(a, b, c, d)) crossings++;

  // Alignment: almost-aligned icons read as a mistake; so do neighbouring boxes of other sizes.
  let nearMisses = 0, uneven = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = center(boxes[i].icon), b = center(boxes[j].icon);
    for (const d of [Math.abs(a.x - b.x), Math.abs(a.y - b.y)]) if (d >= 1 && d <= 20) nearMisses++;
  }
  // A container is uneven when a sibling beside it reaches further up/down (left/right)
  // and no sibling of its own column (row) fills that stretch.
  for (const g of groups) {
    const a = absOf(g.attrs.id)!;
    const sibs = groups.filter(o => o !== g && o.attrs.parent === g.attrs.parent).map(o => absOf(o.attrs.id)!);
    const beside = sibs.filter(b => a.y < b.y + b.h && b.y < a.y + a.h), over = sibs.filter(b => a.x < b.x + b.w && b.x < a.x + a.w);
    const top = Math.min(a.y, ...beside.map(b => b.y)), bottom = Math.max(a.y + a.h, ...beside.map(b => b.y + b.h));
    const left = Math.min(a.x, ...over.map(b => b.x)), right = Math.max(a.x + a.w, ...over.map(b => b.x + b.w));
    const filled = (lo: number, hi: number, k: 'y' | 'x') => hi - lo < 0.5 || over.concat(beside).some(b => k === 'y' ? b.x < a.x + a.w && a.x < b.x + b.w && b[k] < hi && b[k] + b.h > lo : b.y < a.y + a.h && a.y < b.y + b.h && b[k] < hi && b[k] + b.w > lo);
    if (!filled(top, a.y, 'y') || !filled(a.y + a.h, bottom, 'y') || !filled(left, a.x, 'x') || !filled(a.x + a.w, right, 'x')) uneven++;
  }

  const all = [...boxes.flatMap(b => b.all), ...groups.map(g => absOf(g.attrs.id)!)];
  const minX = Math.min(...all.map(b => b.x)), minY = Math.min(...all.map(b => b.y));
  const W = Math.max(...all.map(b => b.x + b.w)) - minX, H = Math.max(...all.map(b => b.y + b.h)) - minY;
  const area = Math.round(W * H);
  return {
    overlaps, edgeThroughNode, edgeThroughLabel, outsideParent, diagonals,
    crossings, bends, jogs, length: Math.round(length), area,
    areaPerNode: Math.round(area / Math.max(1, nodes.length)),
    aspect: Math.round((Math.max(W, H) / Math.max(1, Math.min(W, H))) * 100) / 100,
    nearMisses, uneven,
  };
}

function segHitsBox(a: Pt, b: Pt, r: Box): boolean {
  // Axis-aligned segments only need a box overlap test; others are sampled.
  const steps = a.x === b.x || a.y === b.y ? 1 : 20;
  for (let i = 0; i < steps; i++) {
    const p = { x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps };
    const q = { x: a.x + (b.x - a.x) * (i + 1) / steps, y: a.y + (b.y - a.y) * (i + 1) / steps };
    const box = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x) || 0.01, h: Math.abs(q.y - p.y) || 0.01 };
    if (hit(box, r)) return true;
  }
  return false;
}

function properCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
