// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// SEQUENCE diagrams — UML lifelines + ordered messages + fragments, written as
// .drawio: generate_sequence_diagram.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { participantSchema, eventSchema, fragmentSchema, groupSchema as seqGroupSchema } from "#domain/schemas/sequence.ts";
import { text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";


export function sequenceTools(app: Application): ToolDef[] {
  return [
    tool("generate_sequence_diagram",
      "Generate an editable draw.io (.drawio) UML sequence diagram in ONE call. Full UML vocabulary: lifelines with execution/activation bars, sync (filled) / async (open) / reply (dashed) arrowheads, «create» & destroy(✕) messages, found/lost boundary dots, stick-figure actors, participant stereotypes, aggregation boxes (groups), and combined fragments (alt/opt/loop/par/break/critical/ref/neg/assert). Narration fields (title/flow/desc/proof/code), tone, badge, icons and autoplay/stepMs are accepted but not drawn.",
      {
    title: z.string(),
    subtitle: z.string().optional(),
    outputPath: z.string().describe("Output .drawio file path"),
    participants: z.array(participantSchema).describe("Lifeline columns (actors + systems), left→right in the order given."),
    events: z.array(eventSchema).describe("Ordered interactions. Message: { kind:'message', id, from, to, label?, arrow?('sync'|'async'|'reply'), create?, destroy?, found?, lost?, activate?, deactivate? } or note: { kind:'note', id, over:[ids], label }. Top-to-bottom order = array order."),
    fragments: z.array(fragmentSchema).optional().describe("Combined-fragment boxes (alt/opt/loop/par/break/critical/ref/neg/assert) around a contiguous event range (anchored by startId/endId; dividers for the 'else' of an alt)."),
    groups: z.array(seqGroupSchema).optional().describe("Aggregation containers (PlantUML `box`) grouping contiguous participant columns, e.g. { label:'AWS Control Plane', participants:[ids] }."),
    autoActivate: z.boolean().optional().describe("Auto-derive activation bars (default true). Ignored if any message sets activate/deactivate; set false to hide bars."),
  },
      ({ title, subtitle, outputPath, participants, events, fragments, groups, autoActivate }) => {
    const { written } = app.players.writeSequence(outputPath, { title, subtitle, participants, events, fragments, groups, autoActivate });
    const frag = fragments?.length ? `, ${fragments.length} fragment(s)` : "";
    const grp = groups?.length ? `, ${groups.length} group(s)` : "";
    return text(`Sequence diagram saved: ${outputPath}\n${participants.length} participant(s), ${events.length} step(s)${frag}${grp}\nOpen it in draw.io.`, written);
  }),
  ];
}
