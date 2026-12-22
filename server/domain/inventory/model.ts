// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The common model every infrastructure format is normalized to before the
// inventory is built: one RawResource per cloud resource, typed with its
// Terraform resource type (the canonical name), attributes in snake_case so a
// single relation table serves Terraform, CloudFormation, AWS Config and CLI.

export type InventoryFormat = "terraform-hcl" | "terraform-json" | "cloudformation" | "aws-config" | "aws-cli";

export interface RawResource {
  /** Canonical type: the Terraform resource type (aws_lambda_function). */
  type: string;
  /** Terraform label, CloudFormation logical id, or the resource's own name. */
  name: string;
  id?: string;
  arn?: string;
  /** snake_case keys; nested objects/arrays; HCL leaves are raw expression text. */
  attrs: Record<string, unknown>;
  format: InventoryFormat;
  /** File it came from. */
  source: string;
}

/** CamelCase / PascalCase → snake_case (DNSName → dns_name, VpcId → vpc_id, WebACLId → web_acl_id). */
export const snake = (k: string): string =>
  k.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2").replace(/[-\s]+/g, "_").toLowerCase();

/** Deep copy with every object key in snake_case. */
export function snakeKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(snakeKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [snake(k), snakeKeys(x)]));
  return v;
}

/** Every leaf string (numbers/booleans stringified) under a value. */
export function leafStrings(v: unknown, out: string[] = []): string[] {
  if (v == null) return out;
  if (Array.isArray(v)) { for (const x of v) leafStrings(x, out); return out; }
  if (typeof v === "object") { for (const x of Object.values(v as Record<string, unknown>)) leafStrings(x, out); return out; }
  out.push(String(v));
  return out;
}

/** Values at a dotted path; arrays along the way are flattened ("vpc_config.subnet_ids"). */
export function at(v: unknown, path: string): unknown[] {
  let cur: unknown[] = [v];
  for (const part of path.split(".")) {
    const next: unknown[] = [];
    for (const c of cur.flatMap(x => (Array.isArray(x) ? x : [x]))) {
      if (c && typeof c === "object" && part in (c as Record<string, unknown>)) next.push((c as Record<string, unknown>)[part]);
    }
    cur = next;
    if (!cur.length) return [];
  }
  return cur.flatMap(x => (Array.isArray(x) ? x : [x])).filter(x => x != null);
}

/** The plain string of a literal: an HCL `"text"` without interpolation, or a JSON string. */
export function lit(v: unknown): string | undefined {
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  const m = /^"((?:[^"\\$]|\\.)*)"$/.exec(t);
  if (m) return m[1].replace(/\\(.)/g, "$1");
  return /^[^"{}[\]()=\s]+$/.test(t) && !/^(null|aws_|data\.|var\.|local\.)/.test(t) ? t : undefined;
}

/** The first literal found at any of the paths. */
export function litAt(v: unknown, ...paths: string[]): string | undefined {
  for (const p of paths) for (const x of at(v, p)) { const s = lit(x); if (s) return s; }
  return undefined;
}

/** `Name` tag from tags as an object or as raw HCL `{ Name = "x" }` text. */
export function nameTag(attrs: Record<string, unknown>): string | undefined {
  const t = attrs.tags;
  if (Array.isArray(t)) { // CLI/Config: [{ key, value }]
    for (const x of t) if (x && typeof x === "object" && /^name$/i.test(String((x as Record<string, unknown>).key))) return String((x as Record<string, unknown>).value);
    return undefined;
  }
  if (t && typeof t === "object") return lit((t as Record<string, unknown>).name ?? (t as Record<string, unknown>).Name);
  if (typeof t === "string") return /"?Name"?\s*=\s*"([^"]*)"/.exec(t)?.[1];
  return undefined;
}
