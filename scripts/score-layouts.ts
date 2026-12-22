// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Print the layout quality of every scenario (test/fixtures/scenarios) and
// leave the .drawio files — and PNGs when the draw.io CLI is installed — in a
// folder to look at. Dev only; Node ≥ 22.18 runs the TypeScript directly.
//   node scripts/score-layouts.ts [outDir] [--png] [--baseline]
//   --baseline rewrites test/fixtures/scenarios/baseline.json with these scores.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { runScenario, scenarioNames, SCENARIOS } from '../test/support/scenarios.ts';

const args = process.argv.slice(2);
const out = args.find(a => !a.startsWith('--')) ?? mkdtempSync(join(tmpdir(), 'vela-layouts-'));
mkdirSync(out, { recursive: true });
const cli = ['/Applications/draw.io.app/Contents/MacOS/draw.io', 'drawio'].find(c => { try { execFileSync(c, ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } });

const rows: Record<string, Record<string, number>> = {};
for (const name of scenarioNames()) {
  const { path, score } = await runScenario(name, out);
  rows[name] = { ...score };
  if (args.includes('--png') && cli) execFileSync(cli, ['-x', '-f', 'png', '-s', '1', '-o', path.replace(/\.drawio$/, '.png'), path], { stdio: 'ignore' });
}
console.table(rows);
console.log(`files: ${out}`);
if (args.includes('--baseline')) {
  writeFileSync(join(SCENARIOS, 'baseline.json'), JSON.stringify(rows, null, 2) + '\n');
  console.log('baseline written');
}
