// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The layout scenarios (test/fixtures/scenarios/<name>.json = { tool, args }),
// run through the tool registry in-process and scored.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { registry } from './app.ts';
import { scoreDrawio } from './layout-score.ts';
import type { Score } from './layout-score.ts';

export const ROOT = resolve(import.meta.dirname, '..', '..');
export const SCENARIOS = join(ROOT, 'test', 'fixtures', 'scenarios');
export const scenarioNames = (): string[] => readdirSync(SCENARIOS).filter(f => f.endsWith('.json') && f !== 'baseline.json').map(f => f.slice(0, -5)).sort();

/** Render one scenario to `<outDir>/<name>.drawio` and score its first page. */
export async function runScenario(name: string, outDir: string): Promise<{ path: string; xml: string; score: Score }> {
  const { tool, args } = JSON.parse(readFileSync(join(SCENARIOS, `${name}.json`), 'utf-8'));
  const t = registry.tools.find(x => x.name === tool);
  if (!t) throw new Error(`${name}: unknown tool ${tool}`);
  const path = join(outDir, `${name}.drawio`);
  const parsed = z.object(t.shape).parse({ ...args, outputPath: path, ...(args.paths ? { paths: args.paths.map((p: string) => join(ROOT, p)) } : {}) });
  const r = await t.run(parsed);
  if (r.isError) throw new Error(`${name}: ${r.text}`);
  const xml = readFileSync(path, 'utf-8');
  return { path, xml, score: scoreDrawio(xml) };
}
