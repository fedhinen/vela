// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Input shape of the architecture diagram (.drawio): the services, connections
// and groups validate_diagram takes. One source of truth for the tools
// and the published contracts.
import { z } from "zod";
import {
  participantSchema as seqParticipantSchema,
  eventSchema as seqEventSchema,
  fragmentSchema as seqFragmentSchema,
  groupSchema as seqGroupSchema,
} from "./sequence.ts";

// Container types: the AWS4 groups, then the other providers' containers.
export const GROUP_VARIANT_IDS = [
  "aws-cloud", "region", "vpc", "public-subnet", "private-subnet", "availability-zone", "account", "organization", "auto-scaling-group", "group", "corporate-data-center", "on-premises",
  "azure-cloud", "azure-subscription", "azure-resource-group", "azure-region", "azure-vnet", "azure-subnet",
  "gcp-cloud", "gcp-project", "gcp-region", "gcp-zone", "gcp-vpc",
  "k8s-cluster", "k8s-namespace", "k8s-node",
  "ibm-cloud", "ibm-region", "ibm-zone", "ibm-vpc", "ibm-subnet", "ibm-resource-group",
] as const;
export const groupVariantSchema = z.enum(GROUP_VARIANT_IDS).describe("Container type. AWS: official AWS4 group icon + colour. azure-* / gcp-* / k8s-* / ibm-*: a container in the vendor's colour. `group` is a generic logical box.");
export const providerSchema = z.enum(["aws", "azure", "gcp", "k8s", "ibm"]).describe("Icon set of the service (default aws). azure: the Azure icons; gcp: the GCP Icons library; k8s: Kubernetes resources (pod, deployment, service, ingress, …); ibm: the IBM Cloud library.");

// Author-facing text: a plain string or a per-language map { en: '…', pt: '…' }
// (the .drawio takes the first value).
export const langText = z.union([z.string(), z.record(z.string(), z.string())]);

export const serviceSchema = z.object({
  id: z.string(),
  provider: providerSchema.optional(),
  service: langText.describe("Canonical service name of its provider (AWS by default) (e.g. 'Amazon Simple Storage Service', 'Amazon S3', 'NAT Gateway'): when `shape` is omitted it is deduced from this name, so keep it a clean service name, not prose. Put the friendly name in `label`."),
  shape: z.string().optional().describe("Shape name of its provider (see list_shapes). Omitted, it is deduced from `service`."),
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
  variant: groupVariantSchema.optional(),
});

// A UML sequence attached to an architecture (auto_generate_diagram `sequence`): the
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

// An architecture diagram as validate_diagram checks it.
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
