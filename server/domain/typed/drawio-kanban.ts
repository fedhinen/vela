// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// kanban → .drawio. Geometry ported from the React view (adapters/react/typed/kanban.tsx):
// columns side by side (header with count / WIP limit, red when over it) as
// draw.io swimlane containers, cards stacked inside (tags, owner, blocked mark).
import type { KanbanCard, KanbanDoc } from "@aws-sample-live-diagram/core/typed";
import { label, vertex } from "#domain/shared/drawio.ts";
import { BG, LINE, MUTED, PANEL, TEXT, paletteColor, textW, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const COLW = 252, GAP = 16, M = 20, CPAD = 10, CARD_GAP = 10, TL = 17

const hash = (s: unknown) => [...String(s || "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)

function cardHeight(card: KanbanCard, w: number): number {
  const inner = w - 24
  const title = wrapText(card.title, inner, 13)
  let rows = 0, rw = 0, inRow = 0
  for (const t of card.tags || []) {
    const cw = Math.min(textW(t, 11) + 14, inner)
    if (inRow && rw + cw > inner) { rows++; rw = 0; inRow = 0 }
    rw += cw + 6; inRow++
  }
  if (inRow) rows++
  const footer = !!(card.owner || card.blocked)
  return 14 + title.length * TL + (rows ? 6 + rows * 24 : 0) + (footer ? 34 : 4) + 4
}

// title, tag chips, owner, blocked mark — one html label
function cardValue(card: KanbanCard): string {
  const danger = toneColor("danger")
  const tags = (card.tags || []).map(t => {
    const c = paletteColor(hash(t))
    return `&lt;span style=&quot;background-color:${c}29;border:1px solid ${c}8C;border-radius:9px;padding:0 6px;font-size:11px;font-weight:600&quot;&gt;${label(t)}&lt;/span&gt;`
  }).join(" ")
  const foot = [
    card.owner ? `&lt;span style=&quot;color:${MUTED};font-size:12px&quot;&gt;${label(card.owner)}&lt;/span&gt;` : "",
    card.blocked ? `&lt;b style=&quot;color:${danger};font-size:11px&quot;&gt;⛔ Bloqueado&lt;/b&gt;` : "",
  ].filter(Boolean).join(" · ")
  return [`&lt;b&gt;${label(card.title)}&lt;/b&gt;`, tags, foot].filter(Boolean).join("&lt;br&gt;")
}

export const kanbanCells: TypedCells<KanbanDoc> = (doc, dy) => {
  const cols = doc.columns || []
  const cards = doc.cards || []
  const cw = COLW - CPAD * 2
  const danger = toneColor("danger")
  const heads = cols.map(c => wrapText(c.label, COLW - 96, 15))
  const over = cols.map(c => c.limit != null && cards.filter(k => k.column === c.id).length > c.limit)
  const HEAD = Math.max(...heads.map((h, i) => 22 + h.length * 19 + (over[i] ? 18 : 0)), 50) + 6
  const colData = cols.map(c => {
    const list = cards.filter(k => k.column === c.id)
    let y = HEAD + CPAD
    const placed = list.map(k => { const h = cardHeight(k, cw); const p = { k, h, y }; y += h + CARD_GAP; return p })
    return { placed, h: Math.max(y + (list.length ? 0 : 60), HEAD + 80) }
  })
  const colH = Math.max(...colData.map(d => d.h), 160)
  const cells: string[] = []
  cols.forEach((c, i) => {
    const x = M + i * (COLW + GAP)
    const tc = toneColor(c.tone, toneColor("neutral"))
    const n = colData[i].placed.length, ov = over[i]
    const badge = c.limit != null ? `${n}/${c.limit}` : String(n)
    const head = `&lt;b style=&quot;font-size:15px&quot;&gt;${label(c.label)}&lt;/b&gt; &lt;span style=&quot;color:${ov ? danger : MUTED};font-size:12px;font-weight:700&quot;&gt;${badge}&lt;/span&gt;`
      + (ov ? `&lt;br&gt;&lt;b style=&quot;color:${danger};font-size:12px&quot;&gt;Limite de WIP excedido&lt;/b&gt;` : "")
    const colId = `col-${c.id}`
    cells.push(vertex(colId, head, `${TEXT}swimlane;startSize=${HEAD};rounded=1;arcSize=6;fillColor=${tc}33;swimlaneFillColor=${PANEL};strokeColor=${ov ? danger : LINE};strokeWidth=${ov ? 2 : 1.2};align=left;spacingLeft=14;verticalAlign=middle;fontStyle=0;container=1;collapsible=0;`, x, M + dy, COLW, colH))
    for (const { k, h, y } of colData[i].placed) {
      const stroke = k.blocked ? danger : k.tone ? toneColor(k.tone) : LINE
      cells.push(vertex(`card-${k.id}`, cardValue(k), `${TEXT}rounded=1;arcSize=6;fillColor=${BG};strokeColor=${stroke};strokeWidth=${k.blocked || k.tone ? 1.8 : 1.2};align=left;verticalAlign=top;spacingLeft=12;spacingTop=6;fontSize=13;`, CPAD, y, cw, h, colId))
    }
    if (!n) cells.push(vertex(`${colId}-empty`, "Sem cartões", `${TEXT}rounded=1;dashed=1;dashPattern=5 4;fillColor=none;strokeColor=${LINE};fontColor=${MUTED};fontStyle=2;fontSize=12;`, CPAD, HEAD + CPAD, cw, 48, colId))
  })
  return cells
}
