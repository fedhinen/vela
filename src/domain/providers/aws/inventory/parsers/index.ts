// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// One file's text → its format and resources, or null when it is not a
// recognized infrastructure document (a package.json, a README…).
import type { InventoryFormat, RawResource } from "#domain/providers/aws/inventory/model.ts";
import { parseTerraformHcl } from "./hcl.ts";
import { detectStructured, parseCfnYaml, parseStructured } from "./structured.ts";

export interface ParsedFile { format: InventoryFormat; resources: RawResource[] }

/** File extensions worth reading. */
export const INVENTORY_EXTENSIONS = [".tf", ".json", ".tfstate", ".yaml", ".yml", ".template"];

export function parseInventoryFile(path: string, text: string): ParsedFile | null {
  const ext = path.slice(path.lastIndexOf(".")).toLowerCase();
  if (ext === ".tf") {
    const resources = parseTerraformHcl(text, path);
    return resources.length ? { format: "terraform-hcl", resources } : null;
  }
  let doc: unknown;
  try {
    doc = ext === ".yaml" || ext === ".yml" ? parseCfnYaml(text) : JSON.parse(text);
  } catch {
    if (ext !== ".template") return null;
    try { doc = parseCfnYaml(text); } catch { return null; }
  }
  const format = detectStructured(doc);
  if (!format) return null;
  return { format, resources: parseStructured(doc, format, path) };
}
