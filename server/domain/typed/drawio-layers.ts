// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// layers → .drawio. Geometry ported from the React view (adapters/react/typed/layers.tsx):
// full-width bands top → bottom (label + desc left, item chips wrapping right)
// and vertical side rails spanning a range of layers.
import type { LayersDoc } from "@aws-sample-live-diagram/core/typed";
import { label, vertex } from "#domain/shared/drawio.ts";
import { BG, TEXT, paletteColor, textW, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const W0 = 1040, PAD = 20, LABEL_W = 230, BAND_GAP = 10, BAND_PAD = 16
const CHIP_H = 30, CHIP_GAP = 8, CHIP_FS = 13, RAIL_W = 54, RAIL_GAP = 10

export const layersCells: TypedCells<LayersDoc> = (doc, dy) => {
  const layers = doc.layers || []
  const rails = doc.sideRails || []
  const n = layers.length
  const idx = new Map(layers.map((l, i) => [l.id, i]))
  const bandX = PAD, bandW = W0 - 2 * PAD
  const chipX0 = bandX + LABEL_W, chipMaxX = bandX + bandW - BAND_PAD
  const cells: string[] = []

  const bands = layers.map((l, i) => {
    const labelLines = wrapText(l.label, LABEL_W - 40, 16)
    const descLines = l.desc ? wrapText(l.desc, LABEL_W - 40, 12) : []
    const labelH = labelLines.length * 20 + (descLines.length ? 6 + descLines.length * 15 : 0)
    const chips: { t: string; x: number; row: number; w: number; lines: number }[] = []
    let cx = chipX0, row = 0
    for (const it of l.items || []) {
      const lines = wrapText(it, chipMaxX - chipX0 - 24, CHIP_FS)
      const w = Math.min(chipMaxX - chipX0, Math.max(...lines.map(t => textW(t, CHIP_FS))) + 26)
      if (cx + w > chipMaxX && cx > chipX0) { cx = chipX0; row++ }
      chips.push({ t: it, x: cx, row, w, lines: lines.length })
      cx += w + CHIP_GAP
    }
    const rows = chips.length ? row + 1 : 0
    const chipsH = rows * CHIP_H + Math.max(0, rows - 1) * CHIP_GAP
    const h = Math.max(labelH, chipsH, 30) + 2 * BAND_PAD
    return { l, i, c: toneColor(l.tone, paletteColor(i)), y: 0, h, chips, chipsH }
  })
  let y = PAD
  for (const b of bands) { b.y = y; y += b.h + BAND_GAP }
  const H = y - BAND_GAP + PAD

  for (const b of bands) {
    // the label sits in the band's left column; the chips are their own cells
    const value = `&lt;b style=&quot;font-size:16px&quot;&gt;${label(b.l.label)}&lt;/b&gt;` + (b.l.desc ? `&lt;br&gt;&lt;span style=&quot;font-size:12px;color:#5F6B7A&quot;&gt;${label(b.l.desc)}&lt;/span&gt;` : "")
    cells.push(vertex(`layer-${b.l.id}`, value, `${TEXT}rounded=1;arcSize=6;fillColor=${b.c};fillOpacity=13;strokeColor=${b.c};align=left;verticalAlign=middle;spacingLeft=22;spacingRight=${bandW - LABEL_W + 18};`, bandX, b.y + dy, bandW, b.h))
    b.chips.forEach((ch, j) => {
      const cy = b.y + b.h / 2 - b.chipsH / 2 + ch.row * (CHIP_H + CHIP_GAP)
      cells.push(vertex(`layer-${b.l.id}-item-${j}`, label(ch.t), `${TEXT}rounded=1;arcSize=50;fillColor=${BG};strokeColor=${b.c};fontSize=${CHIP_FS};fontStyle=1;`, ch.x, cy + dy, ch.w, CHIP_H))
    })
  }
  rails.forEach((r, k) => {
    let a = 0, z = n - 1
    const s0 = r.span?.[0], s1 = r.span?.[1]
    if (r.span?.length === 2 && s0 != null && s1 != null && idx.has(s0) && idx.has(s1)) {
      a = Math.min(idx.get(s0)!, idx.get(s1)!); z = Math.max(idx.get(s0)!, idx.get(s1)!)
    }
    const top = bands[a]?.y ?? PAD, bot = bands[z] ? bands[z].y + bands[z].h : H - PAD
    const x = W0 - PAD + RAIL_GAP + k * (RAIL_W + RAIL_GAP)
    const c = toneColor(r.tone, toneColor("neutral"))
    cells.push(vertex(`rail-${k}`, label(r.label), `${TEXT}rounded=1;arcSize=18;horizontal=0;fillColor=${c};fillOpacity=16;strokeColor=${c};strokeWidth=1.5;fontSize=14;fontStyle=1;`, x, top + dy, RAIL_W, bot - top))
  })
  return cells
}
