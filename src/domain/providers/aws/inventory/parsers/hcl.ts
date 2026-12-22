// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Minimal HCL reader for Terraform `resource` blocks: block structure, nested
// blocks, and attributes kept as raw expression text (strings with ${}
// interpolation, heredocs, lists, maps, function calls). Enough to find
// resource types, names and the values relations are read from; not an
// evaluator.
import type { RawResource } from "#domain/providers/aws/inventory/model.ts";
import { litAt } from "#domain/providers/aws/inventory/model.ts";

export type HclBody = Record<string, unknown>;
export interface HclBlock { kind: string; labels: string[]; body: HclBody }

class Reader {
  i = 0;
  readonly s: string;
  constructor(s: string) { this.s = s; }
  get done() { return this.i >= this.s.length; }
  peek(o = 0) { return this.s[this.i + o]; }

  /** Skip spaces, newlines and comments. */
  skip(newlines = true) {
    for (;;) {
      const c = this.peek();
      if (c === " " || c === "\t" || c === "\r" || (newlines && c === "\n")) { this.i++; continue; }
      if (c === "#" || (c === "/" && this.peek(1) === "/")) { while (!this.done && this.peek() !== "\n") this.i++; continue; }
      if (c === "/" && this.peek(1) === "*") { const e = this.s.indexOf("*/", this.i + 2); this.i = e < 0 ? this.s.length : e + 2; continue; }
      return;
    }
  }

  ident(): string {
    const m = /^[A-Za-z_][\w-]*/.exec(this.s.slice(this.i, this.i + 256));
    if (!m) return "";
    this.i += m[0].length;
    return m[0];
  }

  /** A quoted string literal starting at `"`, returned without quotes (escapes kept raw). */
  str(): string {
    const start = ++this.i;
    let depth = 0;
    while (!this.done) {
      const c = this.peek();
      if (c === "\\") { this.i += 2; continue; }
      if ((c === "$" || c === "%") && this.peek(1) === "{") { depth++; this.i += 2; continue; }
      if (c === "}" && depth > 0) { depth--; this.i++; continue; }
      if (c === '"' && depth > 0) { this.i++; this.str(); continue; } // nested string inside ${ }
      if (c === '"') { this.i++; return this.s.slice(start, this.i - 1); }
      this.i++;
    }
    return this.s.slice(start);
  }

  /** Raw expression text up to the end of the attribute (newline at bracket depth 0). */
  expr(): string {
    const start = this.i;
    let depth = 0;
    while (!this.done) {
      const c = this.peek();
      if (c === '"') { this.str(); continue; }
      if (c === "<" && this.peek(1) === "<") { this.heredoc(); continue; }
      if (c === "#" || (c === "/" && (this.peek(1) === "/" || this.peek(1) === "*"))) {
        if (depth === 0) break;
        this.skip(); continue;
      }
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") { if (depth === 0) break; depth--; }
      else if (c === "\n" && depth === 0) break;
      this.i++;
    }
    return this.s.slice(start, this.i).trim();
  }

  heredoc() {
    const m = /^<<-?([A-Za-z_]\w*)[^\n]*\n/.exec(this.s.slice(this.i, this.i + 200));
    if (!m) { this.i += 2; return; }
    this.i += m[0].length;
    const end = new RegExp(`^[ \\t]*${m[1]}[ \\t]*$`, "m");
    const rest = this.s.slice(this.i);
    const e = end.exec(rest);
    this.i += e ? e.index + e[0].length : rest.length;
  }

  /** Body until the matching `}` (or end of input at top level). */
  body(top = false): { body: HclBody; blocks: HclBlock[] } {
    const body: HclBody = {};
    const blocks: HclBlock[] = [];
    const put = (k: string, v: unknown) => {
      if (!(k in body)) body[k] = v;
      else body[k] = Array.isArray(body[k]) && !(typeof v === "string") ? [...(body[k] as unknown[]), v] : [body[k], v];
    };
    for (;;) {
      this.skip();
      if (this.done) return { body, blocks };
      if (this.peek() === "}") { this.i++; if (!top) return { body, blocks }; continue; }
      let key = this.peek() === '"' ? this.str() : this.ident();
      if (!key) { this.i++; continue; } // tolerate anything unexpected
      this.skip(false);
      if (this.peek() === "=" && this.peek(1) !== "=") { this.i++; this.skip(false); put(key, this.expr()); continue; }
      const labels: string[] = [];
      for (;;) {
        this.skip(false);
        if (this.peek() === '"') labels.push(this.str());
        else if (/[A-Za-z_]/.test(this.peek() ?? "")) labels.push(this.ident());
        else break;
      }
      this.skip();
      if (this.peek() !== "{") { key = ""; continue; }
      this.i++;
      const inner = this.body();
      const block: HclBlock = { kind: key, labels, body: inner.body };
      if (top) blocks.push(block);
      else put(key, inner.body);
    }
  }
}

/** Top-level blocks of an HCL file. */
export function parseHclBlocks(text: string): HclBlock[] {
  return new Reader(text).body(true).blocks;
}

/** Terraform `resource` blocks as RawResources (only AWS types). */
export function parseTerraformHcl(text: string, source: string): RawResource[] {
  return parseHclBlocks(text)
    .filter(b => b.kind === "resource" && b.labels.length >= 2 && b.labels[0].startsWith("aws_"))
    .map(b => {
      const id = litAt(b.body, "id");
      const arn = litAt(b.body, "arn");
      return { type: b.labels[0], name: b.labels[1], id, arn, attrs: b.body, format: "terraform-hcl" as const, source };
    });
}
