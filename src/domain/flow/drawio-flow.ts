// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Workflow / dataflow / lifecycle → .drawio. Node sizes come from layoutFlow;
// positions and orthogonal edge routes from ELK (the same engine as the
// architecture), which keeps room for the edge labels. Ends on rectangular
// figures are pinned to ELK's; on round or diamond figures draw.io meets the
// outline itself.
import { layoutFlow } from "#domain/layout/flow.ts";
import { DEFAULT_GEOMETRY } from "#domain/layout/geometry.ts";
import { elkLayout } from "#domain/layout/engines/index.ts";
import type { FlowInput, FlowNodeKind, FlowType } from "#domain/schemas/flow.ts";
import { drawioFile, drawioModel, edge, label, titleCell, TITLE_H, vertex } from "#domain/shared/drawio.ts";

const DEFAULT_KIND: Record<FlowType, FlowNodeKind> = { workflow: "task", dataflow: "process", lifecycle: "state" };
const BASE = "html=1;whiteSpace=wrap;fontFamily=Helvetica;fontSize=12;fillColor=#FFFFFF;strokeColor=#5F6B7A;";

/** The draw.io figure of each node kind. */
export const FLOW_KIND_STYLE: Record<FlowNodeKind, string> = {
  start: "ellipse;", end: "ellipse;",
  task: "rounded=1;", process: "rounded=1;", box: "rounded=1;", state: "rounded=1;",
  decision: "rhombus;", choice: "rhombus;",
  subprocess: "shape=process;",
  wait: "shape=delay;",
  datastore: "shape=cylinder3;boundedLbl=1;size=10;",
  external: "rounded=0;strokeWidth=3;",
  initial: "ellipse;fillColor=#000000;strokeColor=#000000;",
  final: "ellipse;shape=doubleEllipse;fillColor=#000000;strokeColor=#000000;",
};

const EDGE = "html=1;rounded=1;edgeStyle=orthogonalEdgeStyle;orthogonalLoop=1;fontFamily=Helvetica;fontSize=11;labelBackgroundColor=#FFFFFF;strokeColor=#5F6B7A;";

export type FlowDrawioInput = Pick<FlowInput, "type" | "title" | "subtitle" | "direction" | "nodes" | "edges">;

const nodeId = (id: string) => `n-${id}`;

// Gaps between figures; edge labels get their own room from ELK.
const FLOW_GEOMETRY = { ...DEFAULT_GEOMETRY, elkNodeNode: 40, elkBetweenLayers: 50 };
const MARGIN = 20;
const PINNED: ReadonlySet<FlowNodeKind> = new Set(["task", "process", "box", "state", "subprocess", "wait", "external"]);
const labelBox = (text: string) => ({ width: Math.ceil(text.length * 6.2) + 10, height: 16 });

export async function generateFlowDrawio(input: FlowDrawioInput): Promise<string> {
  const kindDefault = DEFAULT_KIND[input.type] ?? "task";
  const nodes = input.nodes.map(n => ({ ...n, kind: n.kind || kindDefault }));
  const M = layoutFlow({ direction: input.direction, nodes, edges: input.edges }).M;
  const ids = new Set(nodes.map(n => n.id));
  const edges = input.edges.map((e, i) => ({ e, id: `e-${e.id ?? i}` })).filter(x => ids.has(x.e.from) && ids.has(x.e.to));
  const laid = await elkLayout(
    nodes.map(n => ({ id: n.id, width: M[n.id].w, height: M[n.id].h })),
    edges.map(({ e, id }) => ({ id, source: e.from, target: e.to, ...(e.label ? { label: labelBox(e.label) } : {}) })),
    {},
    { direction: input.direction === "LR" ? "LR" : "TB", geometry: FLOW_GEOMETRY },
  );
  const box = new Map(laid.nodes.map(n => [n.id, { x: n.position.x + MARGIN, y: n.position.y + MARGIN + TITLE_H, w: M[n.id]?.w ?? 0, h: M[n.id]?.h ?? 0 }]));
  const kindOf = new Map(nodes.map(n => [n.id, n.kind]));

  const cells = [titleCell(input.title, input.subtitle)];
  for (const n of nodes) {
    const b = box.get(n.id)!;
    // initial/final are bare markers: their label (if any) sits beside them
    const marker = n.kind === "initial" || n.kind === "final";
    const style = BASE + FLOW_KIND_STYLE[n.kind] + (marker ? "labelPosition=right;align=left;" : "");
    cells.push(vertex(nodeId(n.id), label(n.label, n.sub), style, b.x, b.y, b.w, b.h));
  }
  const ratio = (v: number, from: number, size: number) => Math.min(1, Math.max(0, Math.round(((v - from) / size) * 1000) / 1000));
  for (const { e, id } of edges) {
    const dashed = e.dashed || e.kind === "back";
    let style = EDGE + (dashed ? "dashed=1;" : "") + (e.kind === "async" ? "endArrow=open;endFill=0;" : "endArrow=block;endFill=1;");
    const ends: Parameters<typeof edge>[3] = { source: nodeId(e.from), target: nodeId(e.to) };
    const route = laid.edgePaths[id]?.map(p => ({ x: Math.round(p.x + MARGIN), y: Math.round(p.y + MARGIN + TITLE_H) }));
    if (route && route.length >= 2) {
      const s = box.get(e.from)!, t = box.get(e.to)!, a = route[0], z = route[route.length - 1];
      ends.points = route.slice(1, -1);
      if (PINNED.has(kindOf.get(e.from)!)) style += `exitX=${ratio(a.x, s.x, s.w)};exitY=${ratio(a.y, s.y, s.h)};exitDx=0;exitDy=0;`;
      if (PINNED.has(kindOf.get(e.to)!)) style += `entryX=${ratio(z.x, t.x, t.w)};entryY=${ratio(z.y, t.y, t.h)};entryDx=0;entryDy=0;`;
    }
    cells.push(edge(id, label(e.label ?? ""), style, ends));
  }
  return drawioFile([{ name: input.title || input.type, model: drawioModel(cells) }]);
}
