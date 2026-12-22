// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// tree → .drawio. The tidy layout is the React view's (adapters/react/typed/tree.tsx),
// ported as-is: (breadth, depth) space mapped to x/y, stacked leaves in TB.
import type { TreeDoc, TreeNode } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { LINE, PANEL, TEXT, paletteColor, textW, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const M = 28, SIB = 22, GAP_TB = 54, GAP_LR = 64, STACK_IN = 26, STACK_GAP = 12
const LS = 14, LS_ROOT = 16, SS = 12, LLH = 18, SLH = 15

interface TreeBox { w: number; h: number; size: number }
interface TreeInfo { n: TreeNode; d: number; branch: number; box: TreeBox; kids: string[] }
interface TreePos { c: number; p: number; stack?: boolean }

function boxOf(n: TreeNode, isRoot: boolean, lr: boolean): TreeBox {
  const size = isRoot ? LS_ROOT : LS
  const maxW = lr ? 230 : 196, minW = lr ? 150 : 128
  const w = Math.max(minW, Math.min(maxW, Math.max(textW(n.label, size), n.sub ? textW(n.sub, SS) : 0) + 30))
  const label = wrapText(n.label, w - 24, size)
  const sub = n.sub ? wrapText(n.sub, w - 24, SS) : []
  const h = 14 + label.length * LLH + (sub.length ? 2 + sub.length * SLH : 0) + 12
  return { w, h, size }
}

function layoutTree(doc: TreeDoc, minStack = 4) {
  const nodes = doc.nodes || []
  const lr = doc.direction === "LR"
  const ids = new Set(nodes.map(n => n.id))
  const kids = new Map(nodes.map((n): [string, TreeNode[]] => [n.id, []]))
  for (const n of nodes) if (n.parent && n.parent !== n.id && ids.has(n.parent)) kids.get(n.parent)!.push(n)
  const roots = nodes.filter(n => !n.parent || n.parent === n.id || !ids.has(n.parent))
  const info = new Map<string, TreeInfo>()
  const seen = new Set<string>()
  const visit = (n: TreeNode, d: number, branch: number) => {
    if (seen.has(n.id)) return
    seen.add(n.id)
    info.set(n.id, { n, d, branch, box: boxOf(n, d === 0, lr), kids: [] })
    kids.get(n.id)!.forEach((c, i) => { if (!seen.has(c.id)) { info.get(n.id)!.kids.push(c.id); visit(c, d + 1, d === 0 ? i : branch) } })
  }
  roots.forEach((r, i) => visit(r, 0, i))
  for (const n of nodes) if (!seen.has(n.id)) visit(n, 0, 0) // nodes trapped in a cycle
  const topIds = [...info.values()].filter(v => v.d === 0).map(v => v.n.id)
  const compact = !lr && doc.compactLeaves !== false
  const B = (v: TreeInfo) => (lr ? v.box.h : v.box.w)
  const D = (v: TreeInfo) => (lr ? v.box.w : v.box.h)
  const stacked = (v: TreeInfo) => compact && v.kids.length >= minStack && v.kids.every(k => info.get(k)!.kids.length === 0)
  for (const v of info.values()) if (stacked(v)) {
    const w = Math.max(...v.kids.map(k => info.get(k)!.box.w))
    v.kids.forEach(k => { info.get(k)!.box.w = w })
  }
  const sw = new Map<string, number>()
  const measure = (id: string): number => {
    const v = info.get(id)!
    if (!v.kids.length) { sw.set(id, B(v)); return B(v) }
    v.kids.forEach(measure)
    if (stacked(v)) { const s = Math.max(B(v), STACK_IN + Math.max(...v.kids.map(k => B(info.get(k)!)))); sw.set(id, s); return s }
    const s = Math.max(B(v), v.kids.reduce((a, k) => a + sw.get(k)!, 0) + SIB * (v.kids.length - 1))
    sw.set(id, s); return s
  }
  topIds.forEach(measure)
  const maxD: number[] = []
  for (const v of info.values()) {
    const p = v.n.parent ? info.get(v.n.parent) : undefined
    if (p && stacked(p)) continue
    maxD[v.d] = Math.max(maxD[v.d] || 0, D(v))
  }
  const gap = lr ? GAP_LR : GAP_TB
  const lvl = [M]
  for (let i = 1; i < maxD.length; i++) lvl[i] = lvl[i - 1] + (maxD[i - 1] || 0) + gap
  const pos = new Map<string, TreePos>()
  const place = (id: string, left: number) => {
    const v = info.get(id)!, s = sw.get(id)!
    if (!v.kids.length) { pos.set(id, { c: left + s / 2, p: lvl[v.d] }); return }
    if (stacked(v)) {
      pos.set(id, { c: left + B(v) / 2, p: lvl[v.d] })
      let y = lvl[v.d] + v.box.h + 22
      for (const k of v.kids) {
        const kv = info.get(k)!
        pos.set(k, { c: left + STACK_IN + kv.box.w / 2, p: y, stack: true })
        y += kv.box.h + STACK_GAP
      }
      return
    }
    const total = v.kids.reduce((a, k) => a + sw.get(k)!, 0) + SIB * (v.kids.length - 1)
    let cur = left + (s - total) / 2
    for (const k of v.kids) { place(k, cur); cur += sw.get(k)! + SIB }
    const mid = (pos.get(v.kids[0])!.c + pos.get(v.kids[v.kids.length - 1])!.c) / 2
    pos.set(id, { c: Math.max(left + B(v) / 2, Math.min(left + s - B(v) / 2, mid)), p: lvl[v.d] })
  }
  let cur = M
  for (const id of topIds) { place(id, cur); cur += sw.get(id)! + SIB * 2 }
  let W = 0
  const items = [...info].map(([id, v]) => {
    const q = pos.get(id)!
    const x = lr ? q.p : q.c - v.box.w / 2
    const y = lr ? q.c - v.box.h / 2 : q.p
    W = Math.max(W, x + v.box.w)
    return { id, v, x, y }
  })
  return { lr, items, W: W + M, stacked }
}

const nodeId = (id: string) => `node-${id}`

export const treeCells: TypedCells<TreeDoc> = (doc, dy) => {
  // wide TB trees: also stack pairs/triples of leaves (org-chart style)
  let L = layoutTree(doc)
  if (!L.lr && L.W > 1150) L = layoutTree(doc, 2)
  const cells: string[] = []
  for (const { id, v, x, y } of L.items) {
    const c = v.n.tone ? toneColor(v.n.tone) : v.d === 0 ? toneColor("accent") : paletteColor(v.branch)
    const style = TEXT + `rounded=1;arcSize=8;fontSize=${v.box.size};` + (v.d === 0
      ? `fillColor=${c};strokeColor=${c};fontColor=#FFFFFF;fontStyle=1;`
      : `fillColor=${PANEL};strokeColor=${c};strokeWidth=2;fontStyle=1;`)
    cells.push(vertex(nodeId(id), label(v.n.label, v.n.sub), style, x, y + dy, v.box.w, v.box.h))
  }
  for (const { id, v } of L.items) {
    const stack = L.stacked(v)
    for (const k of v.kids) {
      const ends = L.lr ? "exitX=1;exitY=0.5;entryX=0;entryY=0.5;" : stack ? `exitX=${12 / v.box.w};exitY=1;entryX=0;entryY=0.5;` : "exitX=0.5;exitY=1;entryX=0.5;entryY=0;"
      cells.push(edge(`link-${id}-${k}`, "", `edgeStyle=orthogonalEdgeStyle;rounded=1;endArrow=none;html=1;strokeColor=${LINE};strokeWidth=1.6;${ends}`, { source: nodeId(id), target: nodeId(k) }))
    }
  }
  return cells
}
