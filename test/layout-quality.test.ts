// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Layout quality ratchet: every scenario scores no worse than its stored
// baseline on every metric (lower is better). After an improvement, rewrite
// the baseline with `node scripts/score-layouts.ts --baseline` and look at the
// PNGs (`--png`) before committing it.
import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { runScenario, scenarioNames, SCENARIOS } from './support/scenarios';

const tmp = mkdtempSync(join(tmpdir(), 'layout-quality-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const baseline: Record<string, Record<string, number>> = JSON.parse(readFileSync(join(SCENARIOS, 'baseline.json'), 'utf-8'));

describe('layout quality', () => {
  for (const name of scenarioNames()) {
    it(`${name} is no worse than its baseline`, async () => {
      const { score, xml } = await runScenario(name, tmp);
      expect(xml, 'an AWS icon without a shape').not.toContain('resIcon=mxgraph.aws4.;');
      const base = baseline[name];
      expect(base, `no baseline for ${name}`).toBeTruthy();
      const worse = Object.entries(score).filter(([k, v]) => v > (base[k] ?? Infinity)).map(([k, v]) => `${k} ${base[k]} → ${v}`);
      expect(worse).toEqual([]);
      for (const k of ['overlaps', 'outsideParent', 'diagonals'] as const) expect(score[k], k).toBe(0);
    });
  }
});
