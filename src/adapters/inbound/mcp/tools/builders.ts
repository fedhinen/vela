// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Incremental builder — assemble a diagram in stages instead of one big call:
// diagram_create → (add_services / add_connections / add_groups /
// add_sequence)* → diagram_render. Each draft lives in the session store;
// render writes the .drawio and clears the draft.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import type { DiagramDraft } from "#application/use-cases/drafts.ts";
import { formatValidationReport } from "#domain/architecture/validate.ts";
import { serviceSchema, connectionSchema, groupSchema, sequenceSchema } from "#domain/schemas/architecture.ts";
import { text, tool, toolError } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

const draftSummary = (id: string, d: DiagramDraft) => `draft ${id}: ${d.services.length} service(s), ${d.connections.length} connection(s), ${d.groups.length} group(s)${d.sequences.length ? `, ${d.sequences.length} sequence(s)` : ""}`;


export function builderTools(app: Application): ToolDef[] {
  return [
    tool("diagram_create",
      "Start an incremental diagram draft. Returns a draftId; feed it to diagram_add_services / diagram_add_connections / diagram_add_groups / diagram_add_sequence in any order, then diagram_render to write the .drawio file. Use this when building a diagram in stages; use auto_generate_diagram for a single-shot build.",
      { title: z.string(), subtitle: z.string().optional() },
      ({ title, subtitle }) => {
    const { id } = app.builders.createDiagram({ title, subtitle });
    return text(`Created ${id}. Add pieces with diagram_add_* (draftId="${id}"), then diagram_render.`);
  }),
    tool("diagram_add_services",
      "Append services (nodes) to a draft. Service shape: { id, service, shape?, category, label?, parentId?, subnet?, external?, isApi? }.",
      { draftId: z.string(), services: z.array(serviceSchema) },
      ({ draftId, services }) => {
    const d = app.builders.addServices(draftId, services);
    return text(`Added ${services.length} service(s). ${draftSummary(draftId, d)}`);
  }),
    tool("diagram_add_connections",
      "Append connections (edges) to a draft. Shape: { id, source, target, label?, type?, dashed? }.",
      { draftId: z.string(), connections: z.array(connectionSchema) },
      ({ draftId, connections }) => {
    const d = app.builders.addConnections(draftId, connections);
    return text(`Added ${connections.length} connection(s). ${draftSummary(draftId, d)}`);
  }),
    tool("diagram_add_groups",
      "Append container groups to a draft. Shape: { id, label, parent?, variant? }.",
      { draftId: z.string(), groups: z.array(groupSchema) },
      ({ draftId, groups }) => {
    const d = app.builders.addGroups(draftId, groups);
    return text(`Added ${groups.length} group(s). ${draftSummary(draftId, d)}`);
  }),
    tool("diagram_add_sequence",
      "Attach a UML SEQUENCE view to a draft (participants + ordered messages, alt/opt/loop fragments, notes). The rendered .drawio gets one extra page per sequence: Architecture + Sequence. Call once per sequence; pass `pageName` to name the page.",
      { draftId: z.string(), sequence: sequenceSchema, pageName: z.string().optional().describe("Name of the .drawio page (default 'Sequence')."), pageId: z.string().optional() },
      ({ draftId, sequence, pageName, pageId }) => {
    const { draft: d, pageId: id } = app.builders.addSequence(draftId, sequence, pageName, pageId);
    return text(`Added sequence page "${id}": ${sequence.participants?.length || 0} participant(s), ${sequence.events?.length || 0} event(s). ${draftSummary(draftId, d)}`);
  }),
    tool("diagram_render",
      "Render an incremental draft to an editable draw.io (.drawio) file — the same auto-layout as auto_generate_diagram, plus one page per sequence — then discard the draft. Pass keep:true to keep the draft for further edits.",
      { draftId: z.string(), outputPath: z.string().describe("Output .drawio file path"), keep: z.boolean().optional(), direction: z.enum(["LR", "TB"]).optional().describe("Layout flow: LR = left→right, landscape (default); TB = top→bottom. layout 'flow' only."), layout: z.enum(["flow", "grid"]).optional().describe("flow = laid out by the connections (default); grid = account inventory: each container packs its resources in a near-square grid and the canvas grows as a landscape rectangle, connections move nothing."), },
      async ({ draftId, outputPath, keep, direction, layout }) => {
    const d = app.builders.getDraft(draftId);
    let r;
    try { r = await app.builders.renderDiagram(draftId, outputPath, { keep, direction, layout }); } catch (e) { return toolError(e); }
    return text(`Rendered ${draftSummary(draftId, d)} → ${outputPath}${keep ? " (draft kept)" : " (draft cleared)"}${formatValidationReport(r.report)}`, r.written);
  }),
  ];
}
