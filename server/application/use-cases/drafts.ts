// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The drafts of the staged builders, as kept in a SessionStore.
import type { Connection, Group, SequenceBody, Service } from "#domain/schemas/architecture.ts";
import type { FlowEdge, FlowNode, FlowType } from "#domain/schemas/flow.ts";
import type { Participant, SeqEvent, SeqFragment, SeqGroup } from "#domain/schemas/sequence.ts";

/** An architecture draft: a spec being assembled (diagram_create → diagram_add_* → diagram_render). */
export interface DiagramDraft {
  title: string;
  subtitle: string;
  services: Service[];
  connections: Connection[];
  groups: Group[];
  /** Extra .drawio pages: one per diagram_add_sequence. */
  sequences: { id: string; label?: string; sequence: SequenceBody }[];
}

export interface SequenceDraft {
  title: string;
  subtitle: string;
  participants: Participant[];
  events: SeqEvent[];
  fragments: SeqFragment[];
  groups: SeqGroup[];
  autoActivate: boolean;
}

export interface FlowDraft {
  type: FlowType;
  title: string;
  subtitle: string;
  direction: "TB" | "LR";
  nodes: FlowNode[];
  edges: FlowEdge[];
}
