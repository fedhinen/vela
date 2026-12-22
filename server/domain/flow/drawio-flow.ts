// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Workflow / dataflow / lifecycle → .drawio. Positions come from the shared
// layered layout (layoutFlow, centres); draw.io routes the edges itself.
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
  input.edges.forEach((e, i) => {
    if (!ids.has(e.from) || !ids.has(e.to)) return;
    const dashed = e.dashed || e.kind === "back";
    const style = EDGE + (dashed ? "dashed=1;" : "") + (e.kind === "async" ? "endArrow=open;endFill=0;" : "endArrow=block;endFill=1;");
    cells.push(edge(`e-${e.id ?? i}`, label(e.label ?? ""), style, { source: nodeId(e.from), target: nodeId(e.to) }));
  });
  return drawioFile([{ name: input.title || input.type, model: drawioModel(cells) }]);
}
