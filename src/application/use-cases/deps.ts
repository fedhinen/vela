// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// What every use case may depend on: the driven ports.
// The composition roots (src/main) build one of these per transport.
import type { FlowType } from "#domain/schemas/flow.ts";
import type { DrawioExporter, PackageInfo, Workspace } from "#application/ports/index.ts";

export interface AppDeps {
  workspace: Workspace;
  pkg: PackageInfo;
  drawio: DrawioExporter;
}

export type { FlowType };
