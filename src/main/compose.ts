// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Wiring of the composition root: the Node adapters → the use cases, over an
// unrestricted local workspace (stdio server).
import { createApplication } from "#application/index.ts";
import type { Application } from "#application/index.ts";
import type { Workspace } from "#application/ports/index.ts";
import { DrawioCliExporter, LocalWorkspace, MemorySessionStore, NodePackageInfo } from "#adapters/outbound/index.ts";
import { createToolRegistry } from "#adapters/inbound/mcp/registry.ts";
import type { ToolRegistry } from "#adapters/inbound/mcp/registry.ts";

export type Env = Readonly<Record<string, string | undefined>>;

export interface Composition {
  app: Application;
  registry: ToolRegistry;
  workspace: Workspace;
  pkg: NodePackageInfo;
}

export function compose({ env }: { env: Env }): Composition {
  const pkg = new NodePackageInfo();
  const workspace: Workspace = new LocalWorkspace();
  const app = createApplication({
    workspace,
    pkg,
    drawio: new DrawioCliExporter({ env, platform: process.platform }),
    sessions: { diagrams: new MemorySessionStore("d"), sequences: new MemorySessionStore("s"), flows: new MemorySessionStore("f") },
  });
  return { app, registry: createToolRegistry(app), workspace, pkg };
}
