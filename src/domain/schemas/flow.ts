// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Input shapes for the FLOW-diagram family — workflow, data-flow (DFD), and
// lifecycle/state diagrams. All three are directed node+edge graphs, so they
// share ONE layered auto-layout and ONE .drawio generator, parameterized by
// `type`. One source of truth for the one-shot generate_<type>_diagram and the
// incremental <type>_* builders.
import { z } from "zod";

// The three flow diagram types.
export const flowTypeEnum = z.enum(["workflow", "dataflow", "lifecycle"]);

// Node shapes/roles. The renderer maps each `kind` to a shape; the set is the
// union across the three diagram types so a mixed diagram still renders:
//   workflow  : start · task · decision · subprocess · wait · end
//   dataflow  : external · process · datastore   (edges are the data flows)
//   lifecycle : initial · state · choice · final
// `box` (default) is a plain rounded rectangle when a kind isn't recognized.
export const flowNodeKindEnum = z.enum([
  "box", "start", "task", "decision", "subprocess", "wait", "end",
  "external", "process", "datastore",
  "initial", "state", "choice", "final",
]);

// A node in the graph.
export const flowNodeSchema = z.object({
  id: z.string().describe("Stable id referenced by edges (from/to)."),
  label: z.string().describe("Node label. Empty is allowed for initial/final markers."),
  sub: z.string().optional().describe("Second, smaller line under the label (e.g. a qualifier or actor)."),
  kind: flowNodeKindEnum.optional().describe("Shape/role. workflow: start|task|decision|subprocess|wait|end; dataflow: external|process|datastore; lifecycle: initial|state|choice|final. Defaults to 'task' (workflow), 'process' (dataflow), 'state' (lifecycle)."),
});

// A directed edge. In a data-flow diagram the edge IS the data flow (label it
// with the data name); in workflow/lifecycle it's a transition/branch (label it
// with the guard/condition, e.g. '[approved]').
export const flowEdgeSchema = z.object({
  id: z.string().describe("Stable id."),
  from: z.string().describe("Source node id."),
  to: z.string().describe("Target node id (== from draws a self-loop, e.g. a retry or a self-transition)."),
  label: z.string().optional().describe("Edge label — a guard/branch ('[approved]', '[else]'), a data name ('order.json'), or an event ('onStart')."),
  kind: z.enum(["flow", "branch", "back", "async"]).optional().describe("flow = solid arrow (default); branch = solid (a labeled decision branch); back = a return/loop-back edge drawn dashed; async = open arrowhead (signal/event)."),
  dashed: z.boolean().optional().describe("Force a dashed line regardless of kind."),
});

// The composite input the one-shot generate_<type>_diagram validates and the
// incremental <type>_* builders assemble. `type` selects node-kind defaults and
// the diagram title fallback; the renderer is shared.
export const flowInputSchema = z.object({
  type: flowTypeEnum.describe("workflow | dataflow | lifecycle — selects node-kind defaults + legend."),
  title: z.string(),
  subtitle: z.string().optional(),
  direction: z.enum(["TB", "LR"]).optional().describe("Layout flow direction: TB = top→bottom (default), LR = left→right."),
  nodes: z.array(flowNodeSchema),
  edges: z.array(flowEdgeSchema),
});

// ── Inferred types ──
export type FlowType = z.infer<typeof flowTypeEnum>;
export type FlowNodeKind = z.infer<typeof flowNodeKindEnum>;
export type FlowNode = z.infer<typeof flowNodeSchema>;
export type FlowEdge = z.infer<typeof flowEdgeSchema>;
/** A parsed workflow / dataflow / lifecycle diagram. */
export type FlowInput = z.infer<typeof flowInputSchema>;
