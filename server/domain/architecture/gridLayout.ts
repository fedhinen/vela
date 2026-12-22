// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Inventory layout for the .drawio path (layout: "grid"): no graph engine.
// Each container lays its services out in a near-square grid, and packs that
// block plus its sub-containers in rows up to a landscape target width, so an
// account with hundreds of resources grows as a rectangle, not a tower.
// Edges do not move anything. Pure; returns absolute boxes.

export interface GridBox { x: number; y: number; w: number; h: number }
export interface GridGroup { id: string; parent?: string; label?: unknown }
export interface GridResult {
  /** Service id → top-left of its 48×48 icon. */
  services: Map<string, { x: number; y: number }>;
  /** Group id → its rectangle, parents before children. */
  groups: Map<string, GridBox>;
}

export const ICON = 48;
const CELL_W = 150, CELL_H = 110;        // icon + room for a two-line name below
const PAD = 30, PAD_TOP = 56, GAP = 30;  // container padding, header band, gap between packed items
const LANDSCAPE = 1.6;                   // target width ≈ √(area × 1.6) → wider than tall

interface Item { w: number; h: number; place(x: number, y: number): void }

/** Services of one container in a near-square grid (a bit wider than tall). */
function serviceBlock(ids: readonly string[], out: GridResult): Item {
  const cols = Math.max(1, Math.ceil(Math.sqrt(ids.length * 1.3)));
  const rows = Math.ceil(ids.length / cols);
  return {
    w: cols * CELL_W, h: rows * CELL_H,
    place(x, y) {
      ids.forEach((id, i) => {
        const r = Math.floor(i / cols), c = i % cols;
        out.services.set(id, { x: x + c * CELL_W + (CELL_W - ICON) / 2, y: y + r * CELL_H });
      });
    },
  };
}

/** Shelf-pack items left→right, wrapping at a landscape target width. */
function shelf(items: readonly Item[]): Item {
  if (!items.length) return { w: 0, h: 0, place() {} };
  const area = items.reduce((a, it) => a + (it.w + GAP) * (it.h + GAP), 0);
  const target = Math.max(...items.map(it => it.w), Math.sqrt(area * LANDSCAPE));
  const pos: { it: Item; x: number; y: number }[] = [];
  let x = 0, y = 0, rowH = 0, maxW = 0;
  for (const it of items) {
    if (x > 0 && x + it.w > target) { x = 0; y += rowH + GAP; rowH = 0; }
    pos.push({ it, x, y });
    x += it.w + GAP; rowH = Math.max(rowH, it.h); maxW = Math.max(maxW, x - GAP);
  }
  return { w: maxW, h: y + rowH, place(ox, oy) { for (const p of pos) p.it.place(ox + p.x, oy + p.y); } };
}

export function gridLayout(serviceIds: readonly string[], groups: readonly GridGroup[], membership: Readonly<Record<string, string | undefined>>): GridResult {
  const out: GridResult = { services: new Map(), groups: new Map() };
  const known = new Set(groups.map(g => g.id));
  const svcsOf = new Map<string, string[]>(), kidsOf = new Map<string, GridGroup[]>();
  const rootSvcs: string[] = [], rootGroups: GridGroup[] = [];
  for (const id of serviceIds) {
    const p = membership[id];
    if (p && known.has(p)) (svcsOf.get(p) ?? svcsOf.set(p, []).get(p)!).push(id);
    else rootSvcs.push(id);
  }
  for (const g of groups) {
    if (g.parent && g.parent !== g.id && known.has(g.parent)) (kidsOf.get(g.parent) ?? kidsOf.set(g.parent, []).get(g.parent)!).push(g);
    else rootGroups.push(g);
  }

  const seen = new Set<string>(); // guards a parent cycle
  const groupItem = (g: GridGroup): Item => {
    seen.add(g.id);
    const svcs = svcsOf.get(g.id) ?? [];
    const inner = shelf([...(svcs.length ? [serviceBlock(svcs, out)] : []), ...(kidsOf.get(g.id) ?? []).filter(k => !seen.has(k.id)).map(groupItem)]);
    const labelW = String(g.label ?? "").length * 7 + 60;
    const w = Math.max(inner.w + 2 * PAD, labelW, ICON + 2 * PAD), h = Math.max(inner.h, ICON) + PAD_TOP + PAD;
    return {
      w, h,
      place(x, y) { out.groups.set(g.id, { x, y, w, h }); inner.place(x + PAD, y + PAD_TOP); },
    };
  };
  shelf([...(rootSvcs.length ? [serviceBlock(rootSvcs, out)] : []), ...rootGroups.map(groupItem)]).place(0, 0);
  return out;
}
