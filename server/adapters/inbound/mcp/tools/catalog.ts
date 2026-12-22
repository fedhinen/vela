// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Reference data: the draw.io shape names.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

export function catalogTools(app: Application): ToolDef[] {
  return [
    tool("list_shapes",
      "List common AWS4 drawio shape names for the .drawio path (auto_generate_diagram/generate_diagram, field `shape`). For the interactive HTML path use service display names instead.",
      { category: z.string().optional() },
      ({ category }) => text(JSON.stringify(app.catalog.shapes(category), null, 2))),
  ];
}
