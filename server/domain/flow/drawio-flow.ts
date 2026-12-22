// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Workflow / dataflow / lifecycle → .drawio. Positions come from the shared
// layered layout (layoutFlow, centres); draw.io routes the edges itself, except
// back edges (right side) and edges that skip layers (left side), which get
// waypoints outside the nodes they would otherwise run through.
import { layoutFlow } from "@aws-sample-live-diagram/core";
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

export function generateFlowDrawio(input: FlowDrawioInput): string {
  const kindDefault = DEFAULT_KIND[input.type] ?? "task";
  const nodes = input.nodes.map(n => ({ ...n, kind: n.kind || kindDefault }));
  const L = layoutFlow({ direction: input.direction, nodes, edges: input.edges });
  const cells = [titleCell(input.title, input.subtitle)];
  for (const n of nodes) {
    const m = L.M[n.id];
    // initial/final are bare markers: their label (if any) sits beside them
    const marker = n.kind === "initial" || n.kind === "final";
    const style = BASE + FLOW_KIND_STYLE[n.kind] + (marker ? "labelPosition=right;align=left;" : "");
    cells.push(vertex(nodeId(n.id), label(n.label, n.sub), style, L.X[n.id] - m.w / 2, L.Y[n.id] - m.h / 2 + TITLE_H, m.w, m.h));
  }
  const ids = new Set(nodes.map(n => n.id));
  const isBack = new Map(L.edges.map(g => [g.edge, g.isBack]));
  const TB = L.dir === "TB";
  const lanes = { right: 0, left: 0 };
  input.edges.forEach((e, i) => {
    if (!ids.has(e.from) || !ids.has(e.to)) return;
    const dashed = e.dashed || e.kind === "back";
    let style = EDGE + (dashed ? "dashed=1;" : "") + (e.kind === "async" ? "endArrow=open;endFill=0;" : "endArrow=block;endFill=1;");
    const ends: Parameters<typeof edge>[3] = { source: nodeId(e.from), target: nodeId(e.to) };
    const lo = Math.min(L.layer[e.from], L.layer[e.to]), hi = Math.max(L.layer[e.from], L.layer[e.to]);
    const side = e.from === e.to ? null : isBack.get(e) ? "right" : hi - lo > 1 ? "left" : null;
    if (side) {
      // run outside every node of the layers the edge spans (right/bottom for back edges, left/top for skips)
      const span = nodes.filter(n => L.layer[n.id] >= lo && L.layer[n.id] <= hi);
      const ext = (n: { id: string }, sign: number) => (TB ? L.X[n.id] : L.Y[n.id]) + sign * (TB ? L.M[n.id].w : L.M[n.id].h) / 2;
      const off = 36 + 14 * lanes[side]++;
      const c = side === "right" ? Math.max(...span.map(n => ext(n, 1))) + off : Math.min(...span.map(n => ext(n, -1))) - off;
      const at = (id: string) => (TB ? { x: c, y: L.Y[id] + TITLE_H } : { x: L.X[id], y: c + TITLE_H });
      ends.points = [at(e.from), at(e.to)];
      const p = side === "right" ? (TB ? "X=1;{}Y=0.5;" : "X=0.5;{}Y=1;") : (TB ? "X=0;{}Y=0.5;" : "X=0.5;{}Y=0;");
      style += `exit${p.replace("{}", "exit")}entry${p.replace("{}", "entry")}`;
    }
    cells.push(edge(`e-${e.id ?? i}`, label(e.label ?? ""), style, ends));
  });
  return drawioFile([{ name: input.title || input.type, model: drawioModel(cells) }]);
}
