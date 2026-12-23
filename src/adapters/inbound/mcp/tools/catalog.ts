// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Reference data: the draw.io shape names.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { providerSchema } from "#domain/schemas/architecture.ts";
import { text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

export function catalogTools(app: Application): ToolDef[] {
  return [
    tool("list_shapes",
      "List the draw.io shape names of a provider for the field `shape` (auto_generate_diagram / generate_diagram). aws (default): AWS4 shapes by category; azure: the Azure icons by category; gcp: the GCP Icons by palette; k8s: Kubernetes resources; ibm: the IBM Cloud icons by palette. Every draw.io entry with its title is listed in docs/ICONS.md. Omitted, a shape is deduced from the service name.",
      { category: z.string().optional(), provider: providerSchema.optional() },
      ({ category, provider }) => text(JSON.stringify(app.catalog.shapes(category, provider), null, 2))),
  ];
}
