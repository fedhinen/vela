// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// journey → .drawio. Geometry ported from the React view (adapters/react/typed/journey.tsx):
// columns = steps under stage chevrons; rows = step cards, the emotion curve
// (one curved edge through a face per step), pains and opportunities chips.
import type { JourneyDoc, JourneyStep } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { BG, GRID, LINE, MUTED, PANEL, TEXT, paletteColor, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const COL = 196, GAP = 14, LG = 138, PAD = 20
const STAGE_PAL = [0, 3, 4, 2, 5, 6, 7, 1]
const EMO_TONE: Record<string, string> = { 2: "success", 1: "teal", 0: "neutral", "-1": "warn", "-2": "danger" }
const EMO_LABEL: Record<string, string> = { 2: "Encantado", 1: "Satisfeito", 0: "Neutro", "-1": "Frustrado", "-2": "Irritado" }
const EMO_FACE: Record<string, string> = { 2: "😀", 1: "🙂", 0: "😐", "-1": "🙁", "-2": "😠" }
const CHIP = 12, CHIP_LH = 15

const chipHeights = (texts: string[], w: number) => texts.map(t => wrapText(t, w - 18, CHIP).length * CHIP_LH + 10)
const stackH = (hs: number[]) => hs.reduce((a, h) => a + h + 6, 0)

export const journeyCells: TypedCells<JourneyDoc> = (doc, dy) => {
  const stages = doc.stages || []
  const steps = doc.steps || []
  const personas = doc.personas || []
  const pIdx = new Map(personas.map((p, i) => [p.id, i]))
  const cw = COL - GAP
  const cells: string[] = []

  const cols: { p: JourneyStep | null; si: number }[] = []
  const stageBox = stages.map((s, si) => {
    const own = steps.filter(p => p.stage === s.id)
    const x0 = LG + cols.length * COL
    if (own.length) own.forEach(p => cols.push({ p, si })); else cols.push({ p: null, si })
    return { s, si, x0, w: (cols.length * COL) - (x0 - LG) - GAP }
  })
  const W = LG + cols.length * COL - GAP + PAD
  const colX = (i: number) => LG + i * COL

  let y = PAD
  const personaY = personas.length ? y + 8 : null
  if (personas.length) y += 36
  const stageLines = stageBox.map(b => wrapText(b.s.label, b.w - 40, 14))
  const headH = Math.max(46, ...stageLines.map(l => l.length * 17 + 18))
  const headY = y; y += headH + 14
  const cards = cols.map(c => {
    if (!c.p) return null
    const lines = wrapText(c.p.label, cw - 24, 13)
    const actor = c.p.actor ? (personas[pIdx.get(c.p.actor) ?? -1]?.label || c.p.actor) : null
    const actorLines = actor ? wrapText(actor, cw - 38, 11.5) : []
    return { lines, actor, actorLines, pi: c.p.actor != null ? pIdx.get(c.p.actor) : undefined }
  })
  const cardH = Math.max(56, ...cards.map(c => c ? 20 + c.lines.length * 16 + (c.actor ? 6 + c.actorLines.length * 14 : 0) + 6 : 0))
  const cardY = y; y += cardH + 18
  const hasEmo = steps.some(p => p.emotion != null)
  const emoY = y, LV = 30, emoH = hasEmo ? LV * 4 + 56 : 0
  const levelY = (e: number) => emoY + 36 + (2 - e) * LV
  if (hasEmo) y += emoH + 12
  const pains = cols.map(c => chipHeights(c.p?.pains || [], cw))
  const opps = cols.map(c => chipHeights(c.p?.opportunities || [], cw))
  const painH = Math.max(0, ...pains.map(stackH))
  const oppH = Math.max(0, ...opps.map(stackH))
  const painY = y; if (painH) y += painH + 18
  const oppY = y; if (oppH) y += oppH + 18
  const H = y + PAD - 8

  // personas legend
  if (personaY != null) {
    const legend = personas.map((p, i) => `&lt;font color=&quot;${paletteColor(i + 3)}&quot;&gt;●&lt;/font&gt; ${label(p.label)}`).join("&amp;nbsp;&amp;nbsp;&amp;nbsp;")
    cells.push(vertex("personas", `&lt;b style=&quot;color:${MUTED}&quot;&gt;Personas&lt;/b&gt;&amp;nbsp;&amp;nbsp;&amp;nbsp;${legend}`, `${TEXT}text;align=left;verticalAlign=middle;fontSize=13;`, PAD + 4, personaY - 10 + dy, W - 2 * PAD, 20))
  }
  // row bands
  const band = (id: string, yy: number, h: number, name: string) =>
    cells.push(vertex(id, name, `${TEXT}rounded=1;arcSize=4;fillColor=${PANEL};strokeColor=none;align=left;verticalAlign=top;spacingLeft=12;spacingTop=8;fontSize=13;fontStyle=1;fontColor=${MUTED};`, PAD - 8, yy - 6 + dy, W - 2 * PAD + 16, h + 12))
  band("band-steps", cardY, cardH, "Passos")
  if (hasEmo) band("band-emotion", emoY, emoH, "Emoção")
  if (painH > 0) band("band-pains", painY, painH - 6, "Dores")
  if (oppH > 0) band("band-opportunities", oppY, oppH - 6, "Oportunidades")
  if (hasEmo) for (const e of [2, 1, 0, -1, -2]) {
    cells.push(vertex(`emo-line-${e}`, "", `line;strokeColor=${GRID};strokeWidth=1.2;${e === 0 ? "" : "dashed=1;dashPattern=3 5;"}`, LG - 6, levelY(e) - 5 + dy, W - PAD - LG + 6, 10))
    cells.push(vertex(`emo-label-${e}`, EMO_LABEL[e], `${TEXT}text;align=right;verticalAlign=middle;fontSize=11;fontColor=${MUTED};`, PAD, levelY(e) - 8 + dy, LG - 32, 16))
  }
  // stage chevrons
  stageBox.forEach((b, i) => {
    const c = paletteColor(STAGE_PAL[i % STAGE_PAL.length])
    const x0 = b.x0 - (i ? GAP / 2 : 0), x1 = b.x0 + b.w + GAP / 2 - 2
    cells.push(vertex(`stage-${b.s.id}`, label(b.s.label), `${TEXT}shape=step;perimeter=stepPerimeter;fixedSize=1;size=16;${i ? "" : "notch=0;"}fillColor=${c};strokeColor=none;fontColor=#FFFFFF;fontStyle=1;fontSize=14;`, x0, headY + dy, x1 - x0, headH))
  })
  // step cards + chips
  const chips = (list: string[], hs: number[], x: number, y0: number, tone: string, prefix: string) => {
    const c = toneColor(tone)
    let yy = y0
    list.forEach((t, k) => {
      cells.push(vertex(`${prefix}-${k}`, label(t), `${TEXT}rounded=1;arcSize=10;fillColor=${c};fillOpacity=13;strokeColor=${c};align=left;verticalAlign=top;spacingLeft=10;spacingTop=2;fontSize=${CHIP};`, x, yy + dy, cw, hs[k]))
      yy += hs[k] + 6
    })
  }
  cols.forEach((c, i) => {
    const x = colX(i), card = cards[i]
    const sc = paletteColor(STAGE_PAL[c.si % STAGE_PAL.length])
    if (!c.p || !card) {
      cells.push(vertex(`stage-${stages[c.si].id}-empty`, "", `rounded=1;dashed=1;dashPattern=4 4;fillColor=none;strokeColor=${LINE};`, x, cardY + dy, cw, cardH))
      return
    }
    const who = card.actor ? `&lt;br&gt;&lt;font color=&quot;${card.pi != null ? paletteColor(card.pi + 3) : MUTED}&quot;&gt;●&lt;/font&gt; &lt;span style=&quot;font-size:11.5px;color:${MUTED}&quot;&gt;${label(card.actor)}&lt;/span&gt;` : ""
    cells.push(vertex(`step-${c.p.id}`, `&lt;b&gt;${label(c.p.label)}&lt;/b&gt;${who}`, `${TEXT}rounded=1;arcSize=8;fillColor=${BG};strokeColor=${sc};strokeWidth=1.5;align=left;verticalAlign=top;spacingLeft=12;spacingTop=8;fontSize=13;`, x, cardY + dy, cw, cardH))
    chips(c.p.pains || [], pains[i], x, painY, "danger", `pain-${c.p.id}`)
    chips(c.p.opportunities || [], opps[i], x, oppY, "success", `opp-${c.p.id}`)
  })
  // emotion: a face per step, one curved edge through them
  const faces = cols.flatMap((c, i) => (c.p && c.p.emotion != null ? [{ id: `face-${c.p.id}`, x: colX(i) + cw / 2, y: levelY(c.p.emotion) + dy, e: c.p.emotion }] : []))
  for (const f of faces) cells.push(vertex(f.id, EMO_FACE[f.e], `ellipse;html=1;fillColor=${toneColor(EMO_TONE[f.e])};strokeColor=${BG};strokeWidth=2.5;fontSize=14;`, f.x - 13, f.y - 13, 26, 26))
  if (faces.length > 1) cells.push(edge("emotion-curve", "", `curved=1;endArrow=none;html=1;strokeColor=${MUTED};strokeWidth=2.5;`, { source: faces[0].id, target: faces[faces.length - 1].id, points: faces.slice(1, -1).map(f => ({ x: f.x, y: f.y })) }))
  return cells
}
