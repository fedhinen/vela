// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Reference data: service configs and draw.io shapes.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { failure, text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

export function catalogTools(app: Application): ToolDef[] {
  return [
    tool("list_service_configs",
      "List a service's IaC config fields (CDK/TF properties) — useful when authoring a node's config.iac. For pricing, hand the diagram's sidecar .json to a pricing app such as aws-cost-app-mcp.",
      { service: z.string().optional().describe("Filter by service name (partial match). Omit to list all.") },
      ({ service }) => {
    if (!service) {
      const names = app.catalog.serviceNames();
      return text("Available services (" + names.length + "):\n" + names.join("\n") + "\n\nConfig schema: { iac: [...], label: \"...\" }");
    }
    const matches = app.catalog.serviceConfigs(service);
    if (!matches.length) return text(`No config found for "${service}".`);
    return text(JSON.stringify(matches.map(m => ({ service: m.service, iac: m.fields })), null, 2));
  }),
    tool("list_shapes",
      "List common AWS4 drawio shape names for the .drawio path (auto_generate_diagram/generate_diagram, field `shape`). For the interactive HTML path use service display names instead.",
      { category: z.string().optional() },
      ({ category }) => text(JSON.stringify(app.catalog.shapes(category), null, 2))),
  ];
}
