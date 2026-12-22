// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Input shape of the architecture diagram (.drawio): the services, connections
// and groups the staged builders (diagram_create → diagram_add_* →
// diagram_render) and validate_diagram take. One source of truth for the tools
// and the published contracts.
import { z } from "zod";
import {
  participantSchema as seqParticipantSchema,
  eventSchema as seqEventSchema,
  fragmentSchema as seqFragmentSchema,
  groupSchema as seqGroupSchema,
} from "./sequence.ts";

// Author-facing text: a plain string or a per-language map { en: '…', pt: '…' }
// (the .drawio takes the first value).
export const langText = z.union([z.string(), z.record(z.string(), z.string())]);

export const serviceSchema = z.object({
  id: z.string(),
  service: langText.describe("Canonical AWS service name (e.g. 'Amazon Simple Storage Service', 'Amazon S3', 'NAT Gateway'): when `shape` is omitted it is deduced from this name, so keep it a clean service name, not prose. Put the friendly name in `label`."),
  shape: z.string().optional().describe("AWS4 shape name (see list_shapes). Omitted, it is deduced from `service`."),
  category: z.enum(["compute", "storage", "database", "networking", "security", "integration", "analytics", "ai", "management", "general"]),
  label: langText.optional().describe("Short display name shown under the node icon (e.g. 'Frontend Next.js'). Falls back to `service`."),
  parentId: z.string().optional().describe("ID of the group this service belongs to (from the top-level `groups`). Enables arbitrary nesting: multi-VPC, AZs, accounts, on-prem. Takes precedence over `subnet`."),
  subnet: z.enum(["public", "private"]).optional().describe("Shortcut for single-VPC diagrams: auto-nests under AWS Cloud → VPC → public/private subnet when `groups` is not provided."),
  external: z.boolean().optional(),
  isApi: z.boolean().optional(),
});

export const connectionSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: langText.optional().describe("Short label rendered as a pill on the edge (e.g. a port/protocol like '5432' or 'HTTPS 443')."),
  type: z.enum(["network", "iam", "event", "data"]).optional().describe("Connection semantics, styled distinctly: network (solid), iam (dashed, auth/permission), event (dotted, async/pub-sub), data (solid, read/write)."),
  dashed: z.boolean().optional(),
});

export const groupSchema = z.object({
  id: z.string().describe("Group id referenced by services' parentId and by child groups' parent."),
  label: langText.describe("Display label, e.g. 'VPC A', 'us-east-1a', 'Prod Account'."),
  parent: z.string().optional().describe("Parent group id for nesting (arbitrary depth)."),
  variant: z.enum(["aws-cloud", "region", "vpc", "public-subnet", "private-subnet", "availability-zone", "account", "organization", "auto-scaling-group", "group", "corporate-data-center", "on-premises"]).optional().describe("Container type → official AWS group icon + color."),
});

// A UML sequence attached to an architecture draft (diagram_add_sequence): the
// same shape as generate_sequence_diagram, with `title` optional. It becomes a
// second page of the .drawio.
export const sequenceSchema = z.object({
  title: z.string().optional().describe("Heading above the sequence (defaults to the page name)."),
  subtitle: z.string().optional().describe("One-line context under the title."),
  participants: z.array(seqParticipantSchema).describe("Lifeline columns, in display order (left→right)."),
  events: z.array(seqEventSchema).describe("The flow, in order (kind: 'message' | 'note')."),
  fragments: z.array(seqFragmentSchema).optional().describe("alt/opt/loop/par/break/critical/ref/neg/assert boxes anchored by event ids."),
  groups: z.array(seqGroupSchema).optional().describe("Participant grouping boxes (PlantUML `box`) drawn behind the lifelines."),
  autoActivate: z.boolean().optional().describe("Auto-derive execution/activation bars (default true). Ignored when any message sets activate/deactivate."),
});

// An architecture diagram as the staged builders assemble it.
export const architectureSchema = z.object({
  title: langText,
  subtitle: langText.optional(),
  services: z.array(serviceSchema),
  connections: z.array(connectionSchema),
  groups: z.array(groupSchema).optional().describe("Explicit containers for arbitrary topologies. When omitted, a single AWS Cloud → VPC → public/private subnet tree is derived from each service's `subnet`."),
});

// ── Inferred types (parsed output of the schemas above) ──
export type LangText = z.infer<typeof langText>;
export type Service = z.infer<typeof serviceSchema>;
export type Connection = z.infer<typeof connectionSchema>;
export type Group = z.infer<typeof groupSchema>;
export type SequenceBody = z.infer<typeof sequenceSchema>;
