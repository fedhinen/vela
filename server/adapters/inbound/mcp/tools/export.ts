// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Export: a .drawio to PNG/SVG/PDF.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { failure, text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";


export function exportTools(app: Application): ToolDef[] {
  return [
    tool("export_diagram",
      "Export a .drawio file (from auto_generate_diagram / generate_diagram) to PNG/SVG/PDF. Requires the draw.io desktop CLI (optional dependency).",
      { inputPath: z.string(), outputPath: z.string(), format: z.enum(["png", "svg", "pdf"]).optional().default("png"), scale: z.number().optional().default(2) },
      ({ inputPath, outputPath, format, scale }) => {
    const r = app.export.exportDrawio({ inputPath, outputPath, format, scale });
    switch (r.status) {
      case "input-missing": return failure(`Input not found: ${inputPath}`);
      case "no-converter": return failure(
        "draw.io CLI not found, so this tool can't rasterize the file.\n" +
        "Options:\n" +
        "  - Install it: https://github.com/jgraph/drawio-desktop/releases (or `brew install --cask drawio`), then retry.\n" +
        "  - Or open the .drawio in https://app.diagrams.net and File > Export.\n" +
        "  - For PNG, prefer generate_html_diagram and use the in-browser PNG button (no CLI needed).");
      case "failed": return failure(`Export failed: ${r.message}\nIf on a headless Linux host, install xvfb (apt-get install xvfb).`);
      case "no-output": return failure(`Export ran but no output was produced at ${outputPath}. On headless Linux, ensure xvfb is installed (apt-get install xvfb).`);
      default: return text(`Exported: ${outputPath}`, r.written);
    }
  }),
  ];
}
