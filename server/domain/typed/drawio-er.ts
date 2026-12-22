// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// er → .drawio. Table sizes from the React view (adapters/react/typed/er.tsx),
// placed by the layered layout port (dagre, as in the view); each table is a
// draw.io shape=table with one row per column (PK / FK, name, type), and each
// relation an entityRelation edge with crow's-foot ends per cardinality.
import { dagreLayeredEngine } from "@aws-sample-live-diagram/core/layout-engine";
import type { ErColumn, ErDoc, ErEntity } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { BG, MUTED, textW, toneColor } from "./style.ts";
import type { TypedCells } from "./style.ts";

const HEAD = 38, ROW = 26, ROWN = 40, PADX = 12, BADGE = 26

const monoW = (s: unknown, size: number) => String(s || "").length * size * 0.62

function measure(e: ErEntity) {
  const cols = e.columns || []
  const both = cols.some(c => c.pk && c.fk)
  const anyBadge = cols.some(c => c.pk || c.fk)
  const badgeW = anyBadge ? (both ? BADGE * 2 + 4 : BADGE) + 8 : 0
  const nameW = Math.max(0, ...cols.map(c => Math.max(textW(c.name, 13) * (c.pk ? 1.08 : 1), c.note ? textW(c.note, 11) : 0)))
  const typeW = Math.max(0, ...cols.map(c => monoW((c.type || "") + (c.nullable ? "?" : ""), 12)))
  const w = Math.ceil(Math.max(180, PADX * 2 + badgeW + nameW + 20 + typeW, monoW(e.label, 15) + PADX * 2 + 8))
  const rows = cols.map(c => (c.note ? ROWN : ROW))
  const h = HEAD + (rows.length ? rows.reduce((a, b) => a + b, 0) : 22) + 6
  return { w, h, rows, badgeW, typeW }
}

/** draw.io ER arrow of a cardinality. */
const ER_ARROW: Record<string, string> = { "1": "ERmandOne", "0..1": "ERzeroToOne", "1..*": "ERoneToMany", "0..*": "ERzeroToMany" }

const CELL = "shape=partialRectangle;html=1;whiteSpace=wrap;connectable=0;fillColor=none;top=0;left=0;bottom=0;right=0;overflow=hidden;fontFamily=Helvetica;"

export const erCells: TypedCells<ErDoc> = (doc, dy) => {
  const ents = doc.entities || []
  const ids = new Set(ents.map(e => e.id))
  const rels = (doc.relations || []).filter(r => ids.has(r.from) && ids.has(r.to))
  const LR = (doc.direction || "LR") !== "TB"
  const loopExtra = new Map<string, number>()
  rels.forEach(r => { if (r.from === r.to) loopExtra.set(r.from, Math.max(loopExtra.get(r.from) || 0, 54 + (r.label ? textW(r.label, 12) + 8 : 0))) })
  const m = new Map(ents.map(e => [e.id, measure(e)]))
  const g = dagreLayeredEngine.layout({
    options: { rankdir: LR ? "LR" : "TB", nodesep: LR ? 46 : 60, ranksep: LR ? 120 : 90, edgesep: 24, marginx: 24, marginy: 24 },
    multigraph: true,
    nodes: ents.map(e => ({ id: e.id, width: m.get(e.id)!.w + (loopExtra.get(e.id) || 0), height: m.get(e.id)!.h })),
    edges: rels.flatMap((r, i) => (r.from === r.to ? [] : [{ source: r.from, target: r.to, name: `e${i}`, label: r.label ? { width: textW(r.label, 12) + 14, height: 20, labelpos: "c" as const } : {} }])),
  })
  const cells: string[] = []
  for (const e of ents) {
    const nd = g.nodes[e.id]!, mm = m.get(e.id)!
    const c = toneColor(e.tone, toneColor("info"))
    const tid = `entity-${e.id}`
    cells.push(vertex(tid, label(e.label), `shape=table;startSize=${HEAD};container=1;collapsible=0;childLayout=tableLayout;fixedRows=1;rowLines=0;fontStyle=1;align=center;resizeLast=1;html=1;whiteSpace=wrap;fontFamily=Helvetica;fontSize=15;fillColor=${c}29;swimlaneFillColor=${BG};strokeColor=${c};strokeWidth=1.5;`, nd.x - nd.width / 2, nd.y - mm.h / 2 + dy, mm.w, mm.h))
    const kw = Math.max(32, mm.badgeW), tw = mm.typeW + 20, nw = mm.w - kw - tw
    let y = HEAD
    ;(e.columns || []).forEach((col: ErColumn, k) => {
      const h = mm.rows[k], rid = `${tid}-col-${k}`
      cells.push(vertex(rid, "", "shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;swimlaneBody=0;fillColor=none;collapsible=0;dropTarget=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;top=0;left=0;right=0;bottom=0;html=1;", 0, y, mm.w, h, tid))
      const key = [col.pk ? "PK" : "", col.fk ? "FK" : ""].filter(Boolean).join(" ")
      cells.push(vertex(`${rid}-key`, key, `${CELL}fontStyle=1;fontSize=11;fontColor=${c};`, 0, 0, kw, h, rid))
      const name = (col.pk ? `&lt;b&gt;&lt;u&gt;${label(col.name)}&lt;/u&gt;&lt;/b&gt;` : label(col.name)) + (col.note ? `&lt;br&gt;&lt;span style=&quot;font-size:11px;color:${MUTED}&quot;&gt;${label(col.note)}&lt;/span&gt;` : "")
      cells.push(vertex(`${rid}-name`, name, `${CELL}align=left;spacingLeft=4;fontSize=13;`, kw, 0, nw, h, rid))
      cells.push(vertex(`${rid}-type`, label((col.type || "") + (col.nullable ? "?" : "")), `${CELL}align=right;spacingRight=${PADX};fontSize=12;fontFamily=Courier New;fontColor=${MUTED};`, kw + nw, 0, tw, h, rid))
      y += h
    })
  }
  rels.forEach((r, i) => {
    cells.push(edge(`rel-${i}`, label(r.label ?? ""), `edgeStyle=entityRelationEdgeStyle;html=1;fontSize=12;fontColor=${MUTED};labelBackgroundColor=${BG};strokeColor=${MUTED};strokeWidth=1.6;startArrow=${ER_ARROW[r.fromCard] ?? "none"};endArrow=${ER_ARROW[r.toCard] ?? "none"};startFill=0;endFill=0;startSize=10;endSize=10;`, { source: `entity-${r.from}`, target: `entity-${r.to}` }))
  })
  return cells
}
