// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// gantt → .drawio. Geometry ported from the React view (adapters/react/typed/gantt.tsx):
// tasks without a section first, then each section band and its tasks; a label
// column on the left and a linear time axis (UTC days) on the right, with
// week / month / year ticks by span. Dependencies are finish → start edges.
import type { GanttDoc, GanttSection, GanttTask } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { ACCENT, BG, GRID, LINE, MUTED, PANEL, TEXT, paletteColor, toneColor, wrapText } from "./style.ts";
import type { TypedCells } from "./style.ts";

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
const DAY = 86400000
const M = 24, CHW = 780, SEC_H = 30, BAR_H = 18, LS = 13, LLH = 16, LW = 300

interface GTask { t: GanttTask; i: number; s: number | null; e: number | null; sec: number }
interface TaskRow { type: "task"; x: GTask; lines: string[]; h: number; y: number }
interface SectionRow { type: "section"; s: GanttSection; si: number; h: number; y: number }
type GRow = TaskRow | SectionRow

const parse = (s: unknown): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""))
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null
}
const ymd = (d: number): [number, number, number] => { const t = new Date(d * DAY); return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()] }
const dm = (d: number) => { const [, mo, da] = ymd(d); return `${String(da).padStart(2, "0")}/${String(mo + 1).padStart(2, "0")}` }

function layout(doc: GanttDoc) {
  const sections = doc.sections || []
  const secIdx = new Map(sections.map((s, i): [string, number] => [s.id, i]))
  const tasks = (doc.tasks || []).map((t, i): GTask => {
    const s = parse(t.start)
    let e = t.milestone ? s : parse(t.end)
    if (s != null && !t.milestone) e = e != null ? Math.max(e + 1, s + 1) : s + Math.max(1, Number(t.durationDays) || 1)
    return { t, i, s, e, sec: t.section != null && secIdx.has(t.section) ? secIdx.get(t.section)! : -1 }
  })
  const dated = tasks.filter(x => x.s != null)
  const today = parse(doc.today)
  let lo = Math.min(...dated.map(x => x.s!)), hi = Math.max(...dated.map(x => x.e!))
  if (!dated.length) { lo = parse("2026-01-01")!; hi = lo + 30 }
  if (today != null && today >= lo - 60 && today <= hi + 60) { lo = Math.min(lo, today); hi = Math.max(hi, today + 1) }
  const span0 = Math.max(7, hi - lo)
  const pad = Math.max(2, Math.round(span0 * 0.025))
  lo -= pad; hi += pad
  const span = hi - lo
  const weekly = span <= 80
  const X0 = M + LW
  const X = (d: number) => X0 + ((d - lo) / span) * CHW
  const rows: GRow[] = []
  const add = (x: GTask) => {
    const lines = wrapText(x.t.label, LW - 78, LS)
    rows.push({ type: "task", x, lines, h: Math.max(36, lines.length * LLH + 16), y: 0 })
  }
  tasks.filter(x => x.sec < 0).forEach(add)
  sections.forEach((s, si) => {
    rows.push({ type: "section", s, si, h: SEC_H, y: 0 })
    tasks.filter(x => x.sec === si).forEach(add)
  })
  const HDR = weekly ? 50 : 32
  let y = M + HDR
  for (const r of rows) { r.y = y; y += r.h }
  const H = y + M
  const W = X0 + CHW + M
  const months: { a: number; b: number; yy: number; mm: number }[] = []
  { let [yy, mm] = ymd(lo); for (;;) { const a = Date.UTC(yy, mm, 1) / DAY; if (a >= hi) break; const b = Date.UTC(yy, mm + 1, 1) / DAY; months.push({ a, b, yy, mm }); mm++; if (mm > 11) { mm = 0; yy++ } } }
  const monthPx = CHW * 30.4 / span
  const years: { a: number; b: number; yy: number }[] = []
  if (monthPx < 34) { const [y0] = ymd(lo), [y1] = ymd(hi); for (let yy = y0; yy <= y1; yy++) years.push({ a: Date.UTC(yy, 0, 1) / DAY, b: Date.UTC(yy + 1, 0, 1) / DAY, yy }) }
  const weeks: number[] = []
  if (weekly) { let d = Math.ceil(lo); while (((d % 7) + 7 + 4) % 7 !== 1) d++; for (; d < hi; d += 7) weeks.push(d) } // Mondays (epoch day 0 = Thursday)
  const rowOf = new Map(rows.filter((r): r is TaskRow => r.type === "task").map((r): [string, TaskRow] => [r.x.t.id, r]))
  return { rows, rowOf, W, H, HDR, X, X0, lo, hi, months, years, weeks, today, weekly }
}

const MUTED_TEXT = `${TEXT}text;fontColor=${MUTED};fontSize=13;fontStyle=1;align=center;verticalAlign=middle;`
const rule = (color: string) => `fillColor=${color};strokeColor=none;`

export const ganttCells: TypedCells<GanttDoc> = (doc, dy) => {
  const L = layout(doc)
  const cells: string[] = []
  const clampX = (v: number) => Math.max(L.X0, Math.min(L.X0 + CHW, v))
  const top = M + dy, chartTop = M + L.HDR + dy, chartBot = L.H - M + dy
  const colorOf = (x: GTask) => (x.t.tone ? toneColor(x.t.tone) : x.sec >= 0 ? paletteColor(x.sec) : toneColor("accent"))

  // section bands, behind the grid
  for (const r of L.rows) if (r.type === "section")
    cells.push(vertex(`sec-${r.s.id}`, label(r.s.label), `${TEXT}${rule(PANEL)}align=left;verticalAlign=middle;spacingLeft=14;fontSize=13.5;fontStyle=1;`, M, r.y + dy, L.W - M * 2, r.h))
  // grid: weeks, months (year starts darker when the axis shows years), axes
  for (const d of L.weeks) cells.push(vertex(`grid-w-${d}`, "", rule(GRID), L.X(d), chartTop, 1, chartBot - chartTop))
  for (const m of L.months) if (m.a > L.lo) cells.push(vertex(`grid-m-${m.a}`, "", rule(L.years.length && m.mm !== 0 ? GRID : LINE), L.X(m.a), top, 1, chartBot - top))
  cells.push(vertex("axis-x", "", rule(LINE), L.X0, chartTop, CHW, 1), vertex("axis-y", "", rule(LINE), L.X0, top, 1, chartBot - top))
  // header labels
  if (L.years.length) for (const yv of L.years) {
    const a = clampX(L.X(yv.a)), b = clampX(L.X(yv.b))
    if (b - a > 40) cells.push(vertex(`hdr-y-${yv.yy}`, String(yv.yy), MUTED_TEXT, a, top, b - a, 28))
  } else for (const m of L.months) {
    const a = clampX(L.X(m.a)), b = clampX(L.X(m.b)), w = b - a
    const lab = w >= 62 ? `${MES[m.mm]} ${m.yy}` : w >= 30 ? MES[m.mm] : ""
    if (lab) cells.push(vertex(`hdr-m-${m.a}`, lab, MUTED_TEXT, a, top, w, 28))
  }
  if (L.weekly) for (const d of L.weeks) if (L.X(d) + 30 < L.X0 + CHW) cells.push(vertex(`hdr-w-${d}`, dm(d), `${TEXT}text;fontColor=${MUTED};fontSize=11;align=left;verticalAlign=middle;`, L.X(d) + 2, top + 30, 40, 18))
  // today
  if (L.today != null && L.today >= L.lo && L.today <= L.hi) {
    const tx = L.X(L.today)
    cells.push(vertex("today", "", `line;direction=south;dashed=1;dashPattern=5 4;strokeColor=${ACCENT};strokeWidth=1.6;`, tx - 1, chartTop, 2, chartBot - chartTop))
    cells.push(vertex("today-label", "hoje", `${TEXT}rounded=1;arcSize=50;fillColor=${ACCENT};strokeColor=none;fontColor=#FFFFFF;fontSize=11;fontStyle=1;`, tx - 22, chartBot + 2, 44, 18))
  }
  // tasks: label column, progress / date, bar or milestone diamond
  for (const r of L.rows) {
    if (r.type !== "task") continue
    const { x } = r, c = colorOf(x), cy = r.y + r.h / 2 + dy, id = x.t.id
    cells.push(vertex(`row-${id}`, "", rule(GRID), M, r.y + r.h + dy, L.W - M * 2, 1))
    cells.push(vertex(`label-${id}`, label(x.t.label), `${TEXT}text;align=left;verticalAlign=middle;fontSize=${LS};${x.t.milestone ? "fontStyle=1;" : ""}`, M + 14, r.y + dy, LW - 78, r.h))
    const meta = x.t.milestone ? (x.s != null ? dm(x.s) : "") : x.t.progress != null ? `${Math.round(Math.max(0, Math.min(100, x.t.progress)))}%` : ""
    if (meta) cells.push(vertex(`meta-${id}`, meta, `${TEXT}text;align=right;verticalAlign=middle;fontSize=12;fontColor=${MUTED};`, L.X0 - 60, r.y + dy, 48, r.h))
    if (x.s == null) continue
    if (x.t.milestone) {
      cells.push(vertex(`task-${id}`, "", `rhombus;html=1;fillColor=${c};strokeColor=${BG};strokeWidth=2;`, L.X(x.s) - 10, cy - 10, 20, 20))
    } else {
      const a = L.X(x.s), w = Math.max(4, L.X(x.e!) - a)
      const p = x.t.progress != null ? Math.max(0, Math.min(100, x.t.progress)) / 100 : 0
      cells.push(vertex(`task-${id}`, "", `rounded=1;arcSize=28;html=1;fillColor=${c};fillOpacity=22;strokeColor=${c};strokeWidth=1.3;`, a, cy - BAR_H / 2, w, BAR_H))
      if (p > 0) cells.push(vertex(`task-${id}-progress`, "", `rounded=1;arcSize=28;html=1;fillColor=${c};strokeColor=none;`, a, cy - BAR_H / 2, w * p, BAR_H))
    }
  }
  // dependencies: finish → start
  for (const r of L.rows) {
    if (r.type !== "task" || r.x.s == null) continue
    for (const pid of r.x.t.dependsOn || []) {
      const pr = L.rowOf.get(pid)
      if (!pr || pr.x.s == null) continue
      cells.push(edge(`dep-${pid}-${r.x.t.id}`, "", `edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;exitX=1;exitY=0.5;entryX=0;entryY=0.5;strokeColor=${MUTED};strokeWidth=1.3;endArrow=block;endFill=1;endSize=5;`, { source: `task-${pid}`, target: `task-${r.x.t.id}` }))
    }
  }
  return cells
}
