// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Export: a .drawio to PNG/SVG/PDF (draw.io desktop).
import type { WrittenFile } from "#application/ports/index.ts";
import type { AppDeps } from "./deps.ts";
import { WrittenFiles } from "./files.ts";

export type DrawioExportResult =
  | { status: "input-missing" }
  | { status: "no-converter" }
  | { status: "no-output" }
  | { status: "failed"; message: string }
  | { status: "ok"; written: WrittenFile[] };

export function createExport(deps: AppDeps) {
  const { workspace: ws } = deps;
  return {
    exportDrawio({ inputPath, outputPath, format, scale }: { inputPath: string; outputPath: string; format: "png" | "svg" | "pdf"; scale: number }): DrawioExportResult {
      const input = ws.resolve(inputPath);
      const output = ws.resolve(outputPath);
      if (!ws.exists(input)) return { status: "input-missing" };
      if (!deps.drawio.available()) return { status: "no-converter" };
      try {
        deps.drawio.export({ inputPath: input, outputPath: output, format, scale });
      } catch (e) {
        return { status: "failed", message: e instanceof Error ? e.message : String(e) };
      }
      if (!ws.exists(output)) return { status: "no-output" };
      const files = new WrittenFiles(ws);
      files.add(output);
      return { status: "ok", written: files.list };
    },

  };
}
export type Export = ReturnType<typeof createExport>;
