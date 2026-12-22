// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// FLOW diagrams — workflow, data-flow (DFD) and lifecycle/state: directed
// node+edge graphs written as .drawio with ONE layered auto-layout,
// parameterized by `type`.
// Each type gets generate_<type>_diagram.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import type { FlowType } from "#domain/schemas/flow.ts";
import { flowNodeSchema, flowEdgeSchema } from "#domain/schemas/flow.ts";
import { text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

// Per-type wording so each tool's description reads naturally (the engine and
// schemas are identical; only defaults + vocabulary differ).
const FLOW_TYPES: Record<FlowType, { noun: string; kinds: string; edgeHint: string }> = {
  workflow: {
    noun: "workflow / flowchart",
    kinds: "start · task · decision (diamond branch) · subprocess · wait · end",
    edgeHint: "Label edges with the branch guard (e.g. '[approved]', '[else]').",
  },
  dataflow: {
    noun: "data-flow diagram (DFD)",
    kinds: "external (source/sink) · process · datastore (cylinder)",
    edgeHint: "Each edge IS a data flow — label it with the data that moves (e.g. 'order.json').",
  },
  lifecycle: {
    noun: "lifecycle / state-machine diagram",
    kinds: "initial (●) · state · choice (diamond) · final (◎)",
    edgeHint: "Label edges with the triggering event/transition (e.g. 'onApprove'); self-transitions and loop-backs are drawn as returns.",
  },
};

export function flowTypeTools(app: Application, type: FlowType): ToolDef[] {
  const t = FLOW_TYPES[type];
  return [
    tool(`generate_${type}_diagram`,
      `Generate an editable draw.io (.drawio) ${t.noun} in ONE call. Directed graph with a layered auto-layout, typed node shapes (${t.kinds}) and labeled edges. ${t.edgeHint}`,
      {
      title: z.string(),
      subtitle: z.string().optional(),
      outputPath: z.string().describe("Output .drawio file path"),
      direction: z.enum(["TB", "LR"]).optional().describe("Flow direction: TB = top→bottom (default), LR = left→right."),
      nodes: z.array(flowNodeSchema).describe(`Graph nodes. Kinds for ${type}: ${t.kinds}.`),
      edges: z.array(flowEdgeSchema).describe(`Directed edges (from→to). ${t.edgeHint}`),
    },
      async ({ title, subtitle, outputPath, direction, nodes, edges }) => {
      const { written } = await app.players.writeFlow(outputPath, { type, title, subtitle, direction, nodes, edges });
      return text(`${t.noun} saved: ${outputPath}\n${nodes.length} node(s), ${edges.length} edge(s)\nOpen it in draw.io.`, written);
    }),
  ];
}

/** The three flow families, in registration order. */
export function flowTools(app: Application): ToolDef[] {
  return (["workflow", "dataflow", "lifecycle"] as const).flatMap(type => flowTypeTools(app, type));
}
