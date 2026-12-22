// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// swimlane → .drawio. Grid layout and flow routing ported from the React view
// (adapters/react/typed/swimlane.tsx): distinct `col` values are columns, each
// lane holds as many slot rows as its busiest column; flows run in the free
// channels between nodes (their bends become the edge's waypoints) and edges
// sharing a channel are spread a few px apart.
import type { SwimlaneDoc, SwimlaneFlow, SwimlaneStep } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { BG, LINE, MUTED, PANEL, TEXT, paletteColor, textW, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const M = 24, LH = 140, CW = 192, NW = 152, SH = 116, R = 18, DW = 146
const FS = 14, FLH = 17, SS = 12.5, SLH = 15, DS = 12

type Pt = [number, number]
interface NodeGeom { type: string; hw: number; hh: number }
interface LaneNode { s: SwimlaneStep; li: number; ci: number; slot: number; g: NodeGeom; row: number; x: number; y: number }
interface Route { kind: string; pts: Pt[]; v?: number; v2?: number; h?: number }
interface FlowEdge { f: SwimlaneFlow; k: number; a: LaneNode; b: LaneNode; r: Route }

function nodeGeom(s: SwimlaneStep): NodeGeom {
  const type = s.type || "task"
  if (type === "start" || type === "end") return { type, hw: R, hh: R }
  if (type === "decision") {
    // grow the diamond (up to the column) so the longest line fits its waist
    const words = String(s.label || "").split(/\s+/)
    const lines = wrapText(s.label, Math.max(DW * 0.56, ...words.map(w => textW(w, DS))), DS)
    const lw = Math.max(...lines.map(l => textW(l, DS))) + 16
    const w = Math.min(CW - 14, Math.max(DW, lw / 0.62))
    const dy = ((lines.length - 1) / 2) * SLH + 9
    const hh = Math.min(SH / 2 - 6, Math.max(44, dy / Math.max(0.2, 1 - lw / w)))
    return { type, hw: w / 2, hh }
  }
  const lines = wrapText(s.label, NW - 22, FS)
  return { type, hw: NW / 2, hh: Math.max(25, (lines.length * FLH + 20) / 2) }
}

function layout(doc: SwimlaneDoc) {
  const lanes = doc.lanes || []
  const laneIdx = new Map(lanes.map((l, i): [string, number] => [l.id, i]))
  const steps = (doc.steps || []).filter(s => laneIdx.has(s.lane))
  const cols = [...new Set(steps.map(s => Number(s.col) || 0))].sort((a, b) => a - b)
  const colIdx = new Map(cols.map((c, i): [number, number] => [c, i]))
  const cellCount = new Map<string, number>()
  const nodes: LaneNode[] = steps.map(s => {
    const li = laneIdx.get(s.lane) ?? 0, ci = colIdx.get(Number(s.col) || 0) ?? 0
    const key = `${li}:${ci}`
    const slot = cellCount.get(key) || 0
    cellCount.set(key, slot + 1)
    return { s, li, ci, slot, g: nodeGeom(s), row: 0, x: 0, y: 0 }
  })
  const laneSlots = lanes.map((_, li) => Math.max(1, ...nodes.filter(n => n.li === li).map(n => n.slot + 1)))
  const laneTop: number[] = []
  const rowTop: number[] = []
  const rowOfLaneSlot = new Map<string, number>()
  let y = M
  lanes.forEach((_, li) => {
    laneTop[li] = y
    for (let k = 0; k < laneSlots[li]; k++) { rowOfLaneSlot.set(`${li}:${k}`, rowTop.length); rowTop.push(y); y += SH }
  })
  const H = y + M
  const X0 = M + LH
  const W = X0 + Math.max(1, cols.length) * CW + M
  const bx = (c: number) => X0 + c * CW
  const occ = new Set<string>()
  for (const n of nodes) {
    n.row = rowOfLaneSlot.get(`${n.li}:${n.slot}`) ?? 0
    n.x = bx(n.ci) + CW / 2
    n.y = rowTop[n.row] + SH / 2
    occ.add(`${n.row}:${n.ci}`)
  }
  return { lanes, laneTop, laneSlots, nodes, byId: new Map(nodes.map((n): [string, LaneNode] => [n.s.id, n])), rowTop, occ, W, H, bx }
}
type SwimLayout = ReturnType<typeof layout>

function route(L: SwimLayout, a: LaneNode, b: LaneNode): Route {
  const free = (row: number, c0: number, c1: number) => { for (let c = c0; c <= c1; c++) if (L.occ.has(`${row}:${c}`)) return false; return true }
  const right = (n: LaneNode): Pt => [n.x + n.g.hw, n.y], left = (n: LaneNode): Pt => [n.x - n.g.hw, n.y]
  const rowB = (r: number) => L.rowTop[r] + SH
  if (b.ci > a.ci) {
    const [x1, y1] = right(a), [x2, y2] = left(b)
    if (a.row === b.row && free(a.row, a.ci + 1, b.ci - 1)) return { kind: "straight", pts: [[x1, y1], [x2, y2]] }
    if (a.row !== b.row && free(b.row, a.ci + 1, b.ci - 1)) return { kind: "early", v: a.ci + 1, pts: [[x1, y1], [L.bx(a.ci + 1), y1], [L.bx(a.ci + 1), y2], [x2, y2]] }
    if (a.row !== b.row && free(a.row, a.ci + 1, b.ci - 1)) return { kind: "late", v: b.ci, pts: [[x1, y1], [L.bx(b.ci), y1], [L.bx(b.ci), y2], [x2, y2]] }
    const hy = b.row > a.row ? L.rowTop[b.row] : rowB(b.row)
    const hRow = b.row > a.row ? b.row : b.row + 1
    return { kind: "over", v: a.ci + 1, v2: b.ci, h: hRow, pts: [[x1, y1], [L.bx(a.ci + 1), y1], [L.bx(a.ci + 1), hy], [L.bx(b.ci), hy], [L.bx(b.ci), y2], [x2, y2]] }
  }
  if (b.ci === a.ci && a.row !== b.row) {
    const lo = Math.min(a.row, b.row), hi = Math.max(a.row, b.row)
    let clear = true
    for (let r = lo + 1; r < hi; r++) if (L.occ.has(`${r}:${a.ci}`)) clear = false
    if (clear) {
      const down = b.row > a.row
      return { kind: down ? "down" : "up", pts: [[a.x, down ? a.y + a.g.hh : a.y - a.g.hh], [b.x, down ? b.y - b.g.hh : b.y + b.g.hh]] }
    }
  }
  // back-edge: out of bottom (target at/below) or top (target above), along a row boundary, in from the left
  const up = b.row < a.row
  const sy = up ? a.y - a.g.hh : a.y + a.g.hh
  const hy = up ? L.rowTop[a.row] : rowB(a.row)
  const [x2, y2] = left(b)
  return { kind: up ? "back-up" : "back-down", v: b.ci, h: up ? a.row : a.row + 1, pts: [[a.x, sy], [a.x, hy], [L.bx(b.ci), hy], [L.bx(b.ci), y2], [x2, y2]] }
}

// exit / entry ports of each route kind (where its first / last segment touches the node)
const PORTS: Record<string, string> = {
  straight: "exitX=1;exitY=0.5;entryX=0;entryY=0.5;", early: "exitX=1;exitY=0.5;entryX=0;entryY=0.5;",
  late: "exitX=1;exitY=0.5;entryX=0;entryY=0.5;", over: "exitX=1;exitY=0.5;entryX=0;entryY=0.5;",
  down: "exitX=0.5;exitY=1;entryX=0.5;entryY=0;", up: "exitX=0.5;exitY=0;entryX=0.5;entryY=1;",
  "back-down": "exitX=0.5;exitY=1;entryX=0;entryY=0.5;", "back-up": "exitX=0.5;exitY=0;entryX=0;entryY=0.5;",
}

const stepId = (id: string) => `step-${id}`

export const swimlaneCells: TypedCells<SwimlaneDoc> = (doc, dy) => {
  const L = layout(doc)
  const cells: string[] = []
  const laneColor = (i: number) => { const l = L.lanes[i]; return l.tone ? toneColor(l.tone) : paletteColor(i) }
  // lanes: draw.io swimlanes with a vertical title band
  L.lanes.forEach((l, i) => {
    const c = laneColor(i)
    cells.push(vertex(`lane-${l.id}`, label(l.label), `${TEXT}swimlane;horizontal=0;startSize=${LH};fillColor=${c}24;swimlaneFillColor=${i % 2 ? BG : PANEL};strokeColor=${LINE};fontSize=14;fontStyle=1;container=1;collapsible=0;`, M, L.laneTop[i] + dy, L.W - 2 * M, L.laneSlots[i] * SH))
  })
  // steps
  for (const n of L.nodes) {
    const { g } = n, c = laneColor(n.li)
    let style: string
    if (g.type === "start") style = `ellipse;fillColor=${toneColor("success")};strokeColor=${BG};strokeWidth=2;verticalLabelPosition=bottom;verticalAlign=top;fontSize=${SS};fontStyle=1;`
    else if (g.type === "end") style = `ellipse;fillColor=${BG};strokeColor=${toneColor("danger")};strokeWidth=4;verticalLabelPosition=bottom;verticalAlign=top;fontSize=${SS};fontStyle=1;`
    else if (g.type === "decision") style = `rhombus;fillColor=${BG};strokeColor=${toneColor("warn")};strokeWidth=1.8;fontSize=${DS};fontStyle=1;`
    else style = `rounded=1;arcSize=14;fillColor=${BG};strokeColor=${c};strokeWidth=1.8;fontSize=${FS};fontStyle=1;`
    cells.push(vertex(stepId(n.s.id), label(n.s.label), TEXT + style, n.x - g.hw, n.y - g.hh + dy, g.hw * 2, g.hh * 2))
  }
  // flows: routes, then spread edges that share a channel
  const edges: FlowEdge[] = []
  ;(doc.flows || []).forEach((f, k) => {
    const a = L.byId.get(f.from), b = L.byId.get(f.to)
    if (!a || !b || a === b) return
    edges.push({ f, k, a, b, r: route(L, a, b) })
  })
  const vUse = new Map<number, FlowEdge[]>(), hUse = new Map<number, FlowEdge[]>()
  const push = (m: Map<number, FlowEdge[]>, key: number, e: FlowEdge) => { if (!m.has(key)) m.set(key, []); m.get(key)!.push(e) }
  for (const e of edges) {
    if (e.r.v != null) push(vUse, e.r.v, e)
    if (e.r.v2 != null && e.r.v2 !== e.r.v) push(vUse, e.r.v2, e)
    if (e.r.h != null) push(hUse, e.r.h, e)
  }
  const spread = (list: FlowEdge[]) => new Map(list.map((e, i): [FlowEdge, number] => [e, (i - (list.length - 1) / 2) * 8]))
  for (const [c, list] of vUse) {
    const off = spread(list), X = L.bx(c)
    for (const e of list) e.r.pts = e.r.pts.map(([x, y]): Pt => [Math.abs(x - X) < 0.01 ? x + (off.get(e) ?? 0) : x, y])
  }
  for (const [h, list] of hUse) {
    const off = spread(list), Y = L.rowTop[h] ?? L.H - M
    for (const e of list) {
      const pts = e.r.pts
      e.r.pts = pts.map(([x, y], i): Pt => [x, i > 0 && i < pts.length - 1 && Math.abs(y - Y) < 0.01 ? y + (off.get(e) ?? 0) : y])
    }
  }
  for (const e of edges) {
    const points = e.r.pts.slice(1, -1).map(([x, y]) => ({ x, y: y + dy }))
    cells.push(edge(`flow-${e.k}`, label(e.f.label ?? ""), `edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;${PORTS[e.r.kind]}strokeColor=${MUTED};strokeWidth=1.5;endArrow=block;endFill=1;fontSize=11.5;fontStyle=1;fontColor=${MUTED};labelBackgroundColor=${BG};`, { source: stepId(e.a.s.id), target: stepId(e.b.s.id), points }))
  }
  return cells
}
