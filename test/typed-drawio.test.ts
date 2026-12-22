// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Typed diagrams → .drawio (server/domain/typed): every spec's empty() and
// samples render to valid XML with one cell per document element, and an
// invalid document returns the spec's messages.
import { describe, it, expect } from 'vitest';
import { getDiagramType } from '@aws-sample-live-diagram/core/typed';
import { generateTypedDrawio, DRAWIO_TYPED_KINDS } from '#domain/typed/drawio-typed.ts';
import { mkdtempSync, existsSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { registry } from './support/app';
import { drawioCells } from './support/xml';

type Doc = Record<string, any>;
// Per kind: cell-id pattern → how many cells the document should produce.
const EXPECT: Record<string, (d: Doc) => [RegExp, number][]> = {
  tree: d => [[/^node-/, d.nodes.length], [/^link-/, d.nodes.filter((n: Doc) => n.parent).length]],
  layers: d => [
    [/^layer-(?!.*-item-\d+$)/, d.layers.length],
    [/-item-\d+$/, d.layers.reduce((a: number, l: Doc) => a + (l.items?.length || 0), 0)],
    [/^rail-/, d.sideRails?.length || 0],
  ],
  gantt: d => {
    const ids = new Set(d.tasks.map((t: Doc) => t.id));
    return [
      [/^task-(?!.*-progress$)/, d.tasks.length],
      [/^label-/, d.tasks.length],
      [/^sec-/, d.sections?.length || 0],
      [/^dep-/, d.tasks.reduce((a: number, t: Doc) => a + (t.dependsOn || []).filter((p: string) => ids.has(p)).length, 0)],
    ];
  },
  timeline: d => [[/^event-/, d.events.length], [/^dot-/, d.events.length], [/^stem-/, d.events.length], [/^axis$/, 1]],
  kanban: d => [
    [/^col-(?!.*-empty$)/, d.columns.length],
    [/^card-/, d.cards.filter((c: Doc) => d.columns.some((k: Doc) => k.id === c.column)).length],
  ],
  journey: d => {
    const emo = d.steps.filter((s: Doc) => s.emotion != null).length;
    return [
      [/^stage-(?!.*-empty$)/, d.stages.length],
      [/^step-/, d.steps.length],
      [/^face-/, emo],
      [/^emotion-curve$/, emo > 1 ? 1 : 0],
      [/^pain-/, d.steps.reduce((a: number, s: Doc) => a + (s.pains?.length || 0), 0)],
      [/^opp-/, d.steps.reduce((a: number, s: Doc) => a + (s.opportunities?.length || 0), 0)],
    ];
  },
  swimlane: d => {
    const ids = new Set(d.steps.map((s: Doc) => s.id));
    return [
      [/^lane-/, d.lanes.length],
      [/^step-/, d.steps.length],
      [/^flow-/, (d.flows || []).filter((f: Doc) => ids.has(f.from) && ids.has(f.to) && f.from !== f.to).length],
    ];
  },
  er: d => [
    [/^entity-(?!.*-col-)/, d.entities.length],
    [/-col-\d+$/, d.entities.reduce((a: number, e: Doc) => a + e.columns.length, 0)],
    [/^rel-/, (d.relations || []).length],
  ],
  class: d => [
    [/^class-(?!.*-(attributes|divider|methods)$)/, d.classes.length],
    [/-attributes$/, d.classes.length],
    [/-methods$/, d.classes.length],
    [/^rel-\d+$/, (d.relations || []).length],
  ],
};
// A document each spec must reject.
const INVALID: Record<string, Doc> = {
  tree: { kind: 'tree', nodes: [] },
  layers: { kind: 'layers', layers: [{ id: 'a' }] },
  gantt: { kind: 'gantt', tasks: [{ id: 't', label: 'T' }] },
  timeline: { kind: 'timeline', events: [{ id: 'e', label: 'E' }] },
  kanban: { kind: 'kanban', columns: [{ id: 'a', label: 'A' }], cards: [{ id: 'c', column: 'ghost', title: 'C' }] },
  journey: { kind: 'journey', stages: [], steps: [] },
  swimlane: { kind: 'swimlane', lanes: [{ id: 'l', label: 'L' }], steps: [{ id: 's', lane: 'nope', label: 'S', col: 1 }] },
  er: { kind: 'er', entities: [{ id: 'a', label: 'A', columns: [] }], relations: [{ from: 'a', to: 'b', fromCard: '1', toCard: '9' }] },
  class: { kind: 'class', classes: [{ id: 'a', name: 'A' }], relations: [{ from: 'a', to: 'a', type: 'friendship' }] },
};

const docsOf = (kind: string): Doc[] => {
  const spec = getDiagramType(kind)!;
  return [{ ...spec.empty(), kind }, ...(spec.samples || []).map(s => ({ ...s, kind }))];
};

describe('generateTypedDrawio', () => {
  it('covers every kind it announces with a test', () => {
    expect(Object.keys(EXPECT).sort()).toEqual([...DRAWIO_TYPED_KINDS].sort());
  });

  for (const kind of DRAWIO_TYPED_KINDS) {
    it(`${kind}: empty() and samples give valid XML with one cell per element`, () => {
      for (const doc of docsOf(kind)) {
        const r = generateTypedDrawio(doc);
        if (!r.ok) throw new Error(`${kind} "${doc.title}": ${r.errors.join('; ')}`);
        const ids = drawioCells(r.xml).map(c => c.attrs.id);
        expect(ids).toContain('title');
        for (const [re, n] of EXPECT[kind](doc)) expect(ids.filter(id => re.test(id)).length, `${kind} "${doc.title}" ${re}`).toBe(n);
        expect(new Set(ids).size, 'unique cell ids').toBe(ids.length);
      }
    });

    it(`${kind}: an invalid document returns the spec's messages`, () => {
      const r = generateTypedDrawio(INVALID[kind]);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
    });
  }

  it('rejects a kind without a .drawio generator', () => {
    const r = generateTypedDrawio({ kind: 'venn', sets: [] });
    expect(r.ok).toBe(false);
  });
});

describe('generate_typed_diagram', () => {
  const run = (args: Record<string, unknown>) => registry.tools.find(t => t.name === 'generate_typed_diagram')!.run(args);
  it('writes the .drawio for a valid document and nothing for an invalid one', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'typed-'));
    try {
      const ok = await run({ outputPath: join(tmp, 't.drawio'), diagram: { kind: 'tree', title: 'Org', nodes: [{ id: 'r', label: 'Root' }, { id: 'a', label: 'A', parent: 'r' }] } });
      expect(ok.isError).toBeFalsy();
      expect(existsSync(join(tmp, 't.drawio'))).toBe(true);
      const bad = await run({ outputPath: join(tmp, 'bad.drawio'), diagram: { kind: 'tree', nodes: [] } });
      expect(bad.isError).toBe(true);
      expect(bad.text).toMatch(/Invalid tree diagram/);
      expect(existsSync(join(tmp, 'bad.drawio'))).toBe(false);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  });
});
