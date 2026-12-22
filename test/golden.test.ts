// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Compatibility guard: the MCP tools' inputs only grow (a removed tool or field
// is a deliberate fixture edit), and the core components render the markup
// they rendered before. Fixtures:
//   node test/golden/golden.mjs <base-root> test/golden/fixtures/examples.json
//   GOLDEN_CAPTURE=1 GOLDEN_ROOT=<base-root> npx vitest run test/golden.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';
// @ts-expect-error — plain JS module, no types
import { toolSchemas, renderComponents } from './golden/golden.mjs';

const ROOT = resolve(__dirname, '..');
const FIX = join(__dirname, 'golden', 'fixtures');
const CAPTURE = !!process.env.GOLDEN_CAPTURE;

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
type JsonObj = { [k: string]: Json };
const isObj = (v: Json | undefined): v is JsonObj => !!v && typeof v === 'object' && !Array.isArray(v);

// A JSON Schema `now` accepts every input `base` accepted and requires nothing
// new: same keywords and values, except that objects may gain properties that
// are not required. Returns the incompatibilities found (empty = compatible).
function compatible(base: Json, now: Json | undefined, path: string): string[] {
  if (!isObj(base)) return JSON.stringify(base) === JSON.stringify(now) ? [] : [`${path}: changed`];
  if (!isObj(now)) return [`${path}: removed`];
  const out: string[] = [];
  for (const [k, v] of Object.entries(base)) {
    // A description is documentation, not contract: it may be reworded (e.g. a
    // moved source path). Types, enums, required, properties and items are compared.
    if (k === 'description' && typeof v === 'string') { if (typeof now.description !== 'string') out.push(`${path}.description: removed`); continue; }
    if (k === 'properties' && isObj(v)) {
      const np = isObj(now.properties) ? now.properties : {};
      for (const [p, d] of Object.entries(v)) out.push(...compatible(d, np[p], `${path}.${p}`));
    } else if (k === 'required') {
      const a = JSON.stringify([...(Array.isArray(v) ? v : [])].sort());
      const b = JSON.stringify([...(Array.isArray(now.required) ? now.required : [])].sort());
      if (a !== b) out.push(`${path}: required ${a} → ${b}`);
    } else if (Array.isArray(v)) {
      const n = now[k];
      if (!Array.isArray(n) || n.length !== v.length) out.push(`${path}.${k}: changed`);
      else v.forEach((item, i) => out.push(...compatible(item, n[i], `${path}.${k}[${i}]`)));
    } else {
      out.push(...compatible(v, now[k], `${path}.${k}`));
    }
  }
  if (!('required' in base) && Array.isArray(now.required) && now.required.length) out.push(`${path}: new required ${JSON.stringify(now.required)}`);
  return out;
}

describe.skipIf(CAPTURE)('golden: MCP tools without new fields', () => {
  it('no tool was removed, and existing tool inputs only gained optional fields', async () => {
    const base = JSON.parse(readFileSync(join(FIX, 'examples.json'), 'utf-8')).examples.__tools;
    const now = await toolSchemas(ROOT);
    for (const [tool, schema] of Object.entries<Json>(base)) {
      expect(now[tool], `tool ${tool}`).toBeTruthy();
      expect(compatible(schema, now[tool], tool)).toEqual([]);
    }
  }, 60000);
});

describe('golden: core components', () => {
  it(CAPTURE ? 'captures component markup from GOLDEN_ROOT' : 'render the same markup with the same props', async () => {
    const root = CAPTURE ? resolve(process.env.GOLDEN_ROOT!) : ROOT;
    const now = await renderComponents(root);
    const file = join(FIX, 'components.json');
    if (CAPTURE) { writeFileSync(file, JSON.stringify(now, null, 2) + '\n'); return; }
    expect(existsSync(file)).toBe(true);
    const base = JSON.parse(readFileSync(file, 'utf-8'));
    for (const k of Object.keys(base)) expect(now[k], k).toBe(base[k]);
  });
});
