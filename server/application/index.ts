// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Every use case, wired over one set of application deps. Inbound adapters (the
// MCP tool registry, the CLI) call these and format the results themselves.
import type { AppDeps } from "#application/use-cases/deps.ts";
import { createArchitecture } from "#application/use-cases/architecture.ts";
import { createPlayers } from "#application/use-cases/players.ts";
import { createBuilders } from "#application/use-cases/builders.ts";
import { createExport } from "#application/use-cases/export.ts";
import { createCatalog } from "#application/use-cases/catalog.ts";
import { createInventory } from "#application/use-cases/inventory.ts";

export type { AppDeps } from "#application/use-cases/deps.ts";

export function createApplication(deps: AppDeps) {
  const players = createPlayers(deps);
  const architecture = createArchitecture(deps);
  return {
    pkg: deps.pkg,
    architecture,
    players,
    builders: createBuilders(deps, architecture, players),
    export: createExport(deps),
    catalog: createCatalog(),
    inventory: createInventory(deps, architecture),
  };
}
export type Application = ReturnType<typeof createApplication>;
