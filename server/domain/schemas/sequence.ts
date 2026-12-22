// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Input shape of the UML sequence diagram (.drawio): one source of truth for
// generate_sequence_diagram, the sequence_* builders and diagram_add_sequence.
import { z } from "zod";

// Participant = a lifeline column (an actor or a system/service).
export const participantSchema = z.object({
  id: z.string().describe("Stable id referenced by messages (from/to) and notes/fragments."),
  label: z.string().describe("Header label shown on the lifeline (e.g. 'Lambda seed', 'RHBK')."),
  sub: z.string().optional().describe("Second header line, smaller (e.g. a package/qualifier like 'aft-seed-vault-rhbk')."),
  actor: z.boolean().optional().describe("Render as a UML stick-figure actor instead of a boxed service (for a human role like SA/Dev)."),
  stereotype: z.string().optional().describe("UML stereotype shown above a boxed header in guillemets (e.g. 'boundary', 'control', 'entity', 'service'). Ignored for actors."),
});

// Message = one ordered interaction. Self-messages (from==to) draw a small
// loop. `style:'dashed'` is the convention for a return/response.
export const messageSchema = z.object({
  id: z.string().describe("Stable id (referenced by fragment start/end/divider anchors)."),
  from: z.string().describe("Source participant id. Ignored when `found` is true (message originates from a boundary dot)."),
  to: z.string().describe("Target participant id (== from for a self-message). Ignored when `lost` is true (message vanishes at a boundary dot)."),
  label: z.string().optional().describe("Arrow label (the call/return, kept short)."),
  style: z.enum(["solid", "dashed"]).optional().describe("Legacy: solid (call) or dashed (return). Prefer `arrow`. A bare `style:'dashed'` is treated as arrow:'reply'."),
  arrow: z.enum(["sync", "async", "reply"]).optional().describe("UML arrowhead: sync = solid line + filled head (synchronous call, default); async = solid line + open head (asynchronous signal); reply = dashed line + open head (return/response)."),
  activate: z.boolean().optional().describe("Force-start an execution/activation bar on the `to` participant at this step (explicit-activation mode). If any message sets activate/deactivate, auto-activation is disabled and bars are driven only by these flags."),
  deactivate: z.boolean().optional().describe("Force-close the innermost open activation bar on the `from` participant at this step (typically on a reply)."),
  create: z.boolean().optional().describe("UML create message: the `to` participant is instantiated here — its header drops down to this row and its lifeline starts at this step (nothing drawn above)."),
  destroy: z.boolean().optional().describe("UML destroy message: the `to` participant is destroyed here — its lifeline ends with an X at this step."),
  found: z.boolean().optional().describe("Found message: origin is a filled boundary dot (unknown/external sender); `from` is ignored for geometry."),
  lost: z.boolean().optional().describe("Lost message: target is a filled boundary dot (unknown/external receiver); `to` is ignored for geometry."),
});

// Note = a labeled band over one or a span of participants (a phase marker / aside).
export const noteSchema = z.object({
  id: z.string(),
  over: z.array(z.string()).min(1).describe("Participant id(s) the note spans (1 = single lifeline, 2 = from→to span)."),
  label: z.string().describe("Text inside the note band."),
});

// An ordered event is a message OR a note. `kind` discriminates.
export const eventSchema = z.discriminatedUnion("kind", [
  messageSchema.extend({ kind: z.literal("message") }),
  noteSchema.extend({ kind: z.literal("note") }),
]);

// Fragment = an alt/opt/loop/par box drawn around a contiguous range of events.
// Anchored by event ids; the participant span is derived from the enclosed events.
export const fragmentSchema = z.object({
  kind: z.enum(["alt", "opt", "loop", "par", "break", "critical", "ref", "neg", "assert"]).describe("UML combined-fragment operator (alt/opt/loop/par/break/critical/ref/neg/assert)."),
  label: z.string().describe("Guard/label shown in the fragment's top-left tab (e.g. 'fornecedor inválido')."),
  startId: z.string().describe("Event id where the fragment begins (inclusive)."),
  endId: z.string().describe("Event id where the fragment ends (inclusive)."),
  dividers: z.array(z.object({
    beforeId: z.string().describe("Event id before which the divider line is drawn."),
    label: z.string().describe("Divider label (e.g. '[else] fornecedor active')."),
  })).optional().describe("Interior dividers (e.g. the 'else' of an alt)."),
});

// Group = a named container box that AGGREGATES a set of participant columns
// (PlantUML `box`). Purely structural/visual — drawn behind the lifelines to
// show which participants belong together (e.g. an "AWS Control Plane" vs an
// "On-prem bootstrap" boundary).
export const groupSchema = z.object({
  label: z.string().describe("Container title shown on the group's top-left tab (e.g. 'AWS Control Plane')."),
  participants: z.array(z.string()).min(1).describe("Participant ids enclosed by the box. Should be contiguous columns; the box spans from the leftmost to the rightmost."),
});

// Full input to generate_sequence_diagram — the composite the one-shot tool
// validates and the incremental sequence_* builders assemble.
export const sequenceInputSchema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  participants: z.array(participantSchema),
  events: z.array(eventSchema),
  fragments: z.array(fragmentSchema).optional(),
  groups: z.array(groupSchema).optional().describe("Participant grouping boxes (aggregation containers, PlantUML `box`)."),
  autoActivate: z.boolean().optional().describe("Auto-derive execution/activation bars on the lifelines (default true). Ignored when any message sets activate/deactivate (explicit mode). Set false to hide activation bars entirely."),
});

// ── Inferred types ──
export type Participant = z.infer<typeof participantSchema>;
export type SeqMessage = z.infer<typeof messageSchema>;
export type SeqNote = z.infer<typeof noteSchema>;
export type SeqEvent = z.infer<typeof eventSchema>;
export type SeqFragment = z.infer<typeof fragmentSchema>;
export type SeqGroup = z.infer<typeof groupSchema>;
/** A parsed standalone sequence diagram (generate_sequence_diagram input). */
export type SequenceInput = z.infer<typeof sequenceInputSchema>;
