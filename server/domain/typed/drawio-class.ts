// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// class → .drawio. Box sizes from the React view (adapters/react/typed/class.tsx),
// placed by the layered layout port (dagre TB, a parent class ranked above its
// children); each class is a stacked swimlane (name + stereotype, attributes,
// methods) and each relation a UML edge with its head and multiplicities.
import { dagreLayeredEngine } from "@aws-sample-live-diagram/core/layout-engine";
import type { ClassClass, ClassDoc } from "@aws-sample-live-diagram/core/typed";
import { edge, label, vertex } from "#domain/shared/drawio.ts";
import { htmlValue } from "#domain/shared/xml.ts";
import { BG, LINE, MUTED, TEXT, textW, toneColor } from "./style.ts";
import type { TypedCells } from "./style.ts";

const MEM = 19, PADX = 12

const monoW = (s: unknown, size: number) => String(s || "").length * size * 0.62
const STEREO_TONE: Record<string, string> = { interface: "info", abstract: "purple", enum: "success", service: "teal" }

function measure(c: ClassClass) {
  const at = c.attributes || [], me = c.methods || []
  const nameH = c.stereotype ? 50 : 36
  const atH = at.length ? at.length * MEM + 10 : 12
  const meH = me.length ? me.length * MEM + 10 : 12
  const w = Math.ceil(Math.max(170, monoW(c.name, 15) + PADX * 2 + 6, c.stereotype ? textW(`«${c.stereotype}»`, 12) + PADX * 2 : 0, ...[...at, ...me].map(s => monoW(s, 12) + PADX * 2)))
  return { w, h: nameH + atH + meH, nameH, atH, meH }
}

/** draw.io ends of each UML relation (the diamond sits at the `from` end). */
const REL_STYLE: Record<string, string> = {
  inheritance: "endArrow=block;endFill=0;endSize=14;",
  realization: "endArrow=block;endFill=0;endSize=14;dashed=1;",
  association: "endArrow=open;endFill=0;endSize=12;",
  dependency: "endArrow=open;endFill=0;endSize=12;dashed=1;",
  aggregation: "startArrow=diamondThin;startFill=0;startSize=16;endArrow=none;",
  composition: "startArrow=diamondThin;startFill=1;startSize=16;endArrow=none;",
}

const lines = (list: string[]) => list.map(s => htmlValue(s)).join("&lt;br&gt;")

export const classCells: TypedCells<ClassDoc> = (doc, dy) => {
  const cls = doc.classes || []
  const ids = new Set(cls.map(c => c.id))
  const rels = (doc.relations || []).filter(r => ids.has(r.from) && ids.has(r.to))
  const upward = (t: string | undefined) => t === "inheritance" || t === "realization"
  const loopExtra = new Map<string, number>()
  rels.forEach(r => { if (r.from === r.to) loopExtra.set(r.from, Math.max(loopExtra.get(r.from) || 0, 70 + Math.max(r.label ? textW(r.label, 12) : 0, textW(r.toMult, 12), textW(r.fromMult, 12)))) })
  const m = new Map(cls.map(c => [c.id, measure(c)]))
  const g = dagreLayeredEngine.layout({
    options: { rankdir: "TB", nodesep: 56, ranksep: 80, edgesep: 24, marginx: 24, marginy: 24 },
    multigraph: true,
    nodes: cls.map(c => ({ id: c.id, width: m.get(c.id)!.w + (loopExtra.get(c.id) || 0), height: m.get(c.id)!.h })),
    edges: rels.flatMap((r, i) => {
      if (r.from === r.to) return []
      const [v, w] = upward(r.type) ? [r.to, r.from] : [r.from, r.to]
      return [{ source: v, target: w, name: `e${i}`, label: r.label ? { width: textW(r.label, 12) + 14, height: 20, labelpos: "c" as const } : {} }]
    }),
  })
  const cells: string[] = []
  for (const c of cls) {
    const nd = g.nodes[c.id]!, mm = m.get(c.id)!
    const tone = c.stereotype ? toneColor(STEREO_TONE[c.stereotype.toLowerCase()] ?? "neutral") : toneColor("neutral")
    const cid = `class-${c.id}`
    const head = (c.stereotype ? `&lt;span style=&quot;font-size:12px;font-weight:normal&quot;&gt;${htmlValue(`«${c.stereotype}»`)}&lt;/span&gt;&lt;br&gt;` : "") + label(c.name)
    cells.push(vertex(cid, head, `swimlane;childLayout=stackLayout;horizontal=1;startSize=${mm.nameH};horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;html=1;whiteSpace=wrap;fontFamily=Helvetica;fontSize=15;fontStyle=${c.stereotype === "abstract" ? 3 : 1};fillColor=${tone}29;swimlaneFillColor=${BG};strokeColor=${tone};strokeWidth=1.5;`, nd.x - nd.width / 2, nd.y - mm.h / 2 + dy, mm.w, mm.h))
    const member = `${TEXT}text;align=left;verticalAlign=top;spacingLeft=${PADX - 4};spacingTop=2;fontFamily=Courier New;fontSize=12;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;`
    cells.push(vertex(`${cid}-attributes`, lines(c.attributes || []), member, 0, mm.nameH, mm.w, mm.atH - 1, cid))
    cells.push(vertex(`${cid}-divider`, "", `line;strokeWidth=1;fillColor=none;align=left;verticalAlign=middle;spacingTop=-1;spacingLeft=3;spacingRight=3;rotatable=0;labelPosition=right;points=[];portConstraint=eastwest;strokeColor=${LINE};`, 0, mm.nameH + mm.atH - 1, mm.w, 2, cid))
    cells.push(vertex(`${cid}-methods`, lines(c.methods || []), member, 0, mm.nameH + mm.atH + 1, mm.w, mm.meH - 1, cid))
  }
  rels.forEach((r, i) => {
    const id = `rel-${i}`
    cells.push(edge(id, label(r.label ?? ""), `html=1;rounded=0;edgeStyle=orthogonalEdgeStyle;fontSize=12;fontColor=${MUTED};labelBackgroundColor=${BG};strokeColor=${MUTED};strokeWidth=1.6;${REL_STYLE[r.type] ?? "endArrow=none;"}`, { source: `class-${r.from}`, target: `class-${r.to}` }))
    // multiplicities as edge labels at either end (x = -1 source, 1 target)
    for (const [mult, x, end] of [[r.fromMult, -1, "from"], [r.toMult, 1, "to"]] as const) {
      if (!mult) continue
      cells.push(`        <mxCell id="${id}-${end}" value="${htmlValue(mult)}" style="edgeLabel;resizable=0;html=1;align=${x < 0 ? "left" : "right"};verticalAlign=bottom;fontSize=12;fontStyle=1;fontColor=${MUTED};labelBackgroundColor=none;" vertex="1" connectable="0" parent="${id}">
          <mxGeometry x="${x}" relative="1" as="geometry"><mxPoint x="${x < 0 ? 8 : -8}" y="-4" as="offset" /></mxGeometry>
        </mxCell>`)
    }
  })
  return cells
}
