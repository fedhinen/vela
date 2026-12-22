// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// timeline → .drawio. Geometry ported from the React view (adapters/react/typed/timeline.tsx):
// horizontal = evenly spaced on an axis, cards alternating above / below;
// vertical = axis in the middle, cards alternating left / right.
import type { TimelineDoc, TimelineEvent } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { BG, LINE, MUTED, PANEL, TEXT, paletteColor, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const M = 36, PAD = 14
const DATE_SIZE = 12, LABEL_SIZE = 15, DESC_SIZE = 12.5
const LABEL_LH = 19, DESC_LH = 16, DATE_H = 22

const cardH = (ev: TimelineEvent, cw: number): number => {
  const inner = cw - PAD * 2
  const lines = wrapText(ev.label, inner, LABEL_SIZE).length
  const desc = ev.desc ? wrapText(ev.desc, inner, DESC_SIZE).length : 0
  return PAD + DATE_H + 8 + lines * LABEL_LH + (desc ? 4 + desc * DESC_LH : 0) + PAD - 4
}

// date (in the event colour), label, description — one html label
const cardValue = (ev: TimelineEvent, c: string): string =>
  `&lt;b style=&quot;color:${c};font-size:${DATE_SIZE}px&quot;&gt;${label(ev.date)}&lt;/b&gt;&lt;br&gt;&lt;b style=&quot;font-size:${LABEL_SIZE}px&quot;&gt;${label(ev.label)}&lt;/b&gt;`
  + (ev.desc ? `&lt;br&gt;&lt;span style=&quot;font-size:${DESC_SIZE}px;color:${MUTED}&quot;&gt;${label(ev.desc)}&lt;/span&gt;` : "")

export const timelineCells: TypedCells<TimelineDoc> = (doc, dy) => {
  const events = doc.events || []
  const vertical = doc.orientation === "vertical"
  const cells: string[] = []
  const colorOf = (ev: TimelineEvent, i: number) => (ev.tone ? toneColor(ev.tone) : paletteColor(i))
  const card = (ev: TimelineEvent, i: number, x: number, y: number, cw: number, h: number) =>
    vertex(`event-${ev.id}`, cardValue(ev, colorOf(ev, i)), `${TEXT}rounded=1;arcSize=6;fillColor=${PANEL};strokeColor=${colorOf(ev, i)};strokeWidth=1.5;align=left;verticalAlign=top;spacing=${PAD};`, x, y + dy, cw, h)
  const dot = (ev: TimelineEvent, i: number, cx: number, cy: number) =>
    vertex(`dot-${ev.id}`, "", `ellipse;fillColor=${colorOf(ev, i)};strokeColor=${BG};strokeWidth=3;`, cx - 8, cy - 8 + dy, 16, 16)
  const stem = (ev: TimelineEvent, i: number) =>
    edge(`stem-${ev.id}`, "", `endArrow=none;html=1;strokeColor=${colorOf(ev, i)};strokeWidth=2;`, { source: `dot-${ev.id}`, target: `event-${ev.id}` })
  const axis = (x1: number, y1: number, x2: number, y2: number) =>
    edge("axis", "", `endArrow=block;endFill=1;html=1;strokeColor=${LINE};strokeWidth=3;`, { sourcePoint: { x: x1, y: y1 + dy }, targetPoint: { x: x2, y: y2 + dy } })

  if (!vertical) {
    const CW = 210, SP = 128, STEM = 34
    const hs = events.map(ev => cardH(ev, CW))
    const upH = Math.max(0, ...hs.filter((_, i) => i % 2 === 0))
    const axisY = M + upH + STEM
    const W = M * 2 + Math.max(0, events.length - 1) * SP + CW
    cells.push(axis(M / 2, axisY, W - M / 2, axisY))
    events.forEach((ev, i) => {
      const cx = M + CW / 2 + i * SP, up = i % 2 === 0
      cells.push(card(ev, i, cx - CW / 2, up ? axisY - STEM - hs[i] : axisY + STEM, CW, hs[i]), dot(ev, i, cx, axisY), stem(ev, i))
    })
    return cells
  }
  const CW = 320, GAP = 46, TOP = 22
  const hs = events.map(ev => cardH(ev, CW))
  const ys: number[] = []
  events.forEach((_, i) => {
    let y = M + TOP
    if (i >= 1) y = Math.max(y, ys[i - 1] + 58)
    if (i >= 2) y = Math.max(y, ys[i - 2] + hs[i - 2] + 18)
    ys.push(y)
  })
  const AX = M + CW + GAP
  const H = Math.max(M * 2 + 60, ...events.map((_, i) => ys[i] - TOP + hs[i] + M))
  cells.push(axis(AX, M / 2, AX, H - M / 2))
  events.forEach((ev, i) => {
    const left = i % 2 === 0
    cells.push(card(ev, i, left ? AX - GAP - CW : AX + GAP, ys[i] - TOP, CW, hs[i]), dot(ev, i, AX, ys[i]), stem(ev, i))
  })
  return cells
}
