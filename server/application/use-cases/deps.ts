// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// What every use case may depend on: the driven ports.
// The composition roots (server/main) build one of these per transport.
import type { FlowType } from "#domain/schemas/flow.ts";
import type { DrawioExporter, PackageInfo, SessionStore, Workspace } from "#application/ports/index.ts";
import type { DiagramDraft, FlowDraft, SequenceDraft } from "./drafts.ts";

export interface AppDeps {
  workspace: Workspace;
  pkg: PackageInfo;
  drawio: DrawioExporter;
  sessions: {
    diagrams: SessionStore<DiagramDraft>;
    sequences: SessionStore<SequenceDraft>;
    flows: SessionStore<FlowDraft>;
  };
}

export type { FlowType };
