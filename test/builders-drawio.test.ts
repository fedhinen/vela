// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Staged architecture drafts render to .drawio: the auto-layout page plus one
// page per sequence tab.
import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { app } from './support/app';
import { drawioCells, findAll, parseXml } from './support/xml';

const tmp = mkdtempSync(join(tmpdir(), 'builders-drawio-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('diagram_render → .drawio', () => {
  it('writes the architecture page and a page per sequence tab', async () => {
    const { id } = app.builders.createDiagram({ title: 'Orders', subtitle: 'staged' });
    app.builders.addServices(id, [
      { id: 'api', service: 'Amazon API Gateway', category: 'networking' },
      { id: 'fn', service: 'AWS Lambda', category: 'compute', label: 'handler' },
    ] as any);
    app.builders.addConnections(id, [{ id: 'c1', source: 'api', target: 'fn', label: 'invoke' }] as any);
    app.builders.addSequenceTab(id, {
      participants: [{ id: 'api', label: 'API' }, { id: 'fn', label: 'Lambda' }],
      events: [{ kind: 'message', id: 'm1', from: 'api', to: 'fn', label: 'invoke' }],
    } as any, 'Flow');
    const out = join(tmp, 'draft.drawio');
    const r = await app.builders.renderDiagram(id, out, {});
    expect(r.written.map(w => w.path)).toContain(out);
    const xml = readFileSync(out, 'utf-8');
    expect(findAll(parseXml(xml), 'diagram').map(d => d.attrs.name)).toEqual(['Architecture', 'Flow']);
    const cells = drawioCells(xml);
    // the shape is derived from the service name when the draft gives none
    expect(cells.find(c => c.attrs.id === 'svc-fn')!.attrs.style).toContain('resIcon=mxgraph.aws4.lambda;');
    expect(cells.find(c => c.attrs.id === 'c1')!.attrs.edge).toBe('1');
    expect(cells.filter(c => c.attrs.style.includes('shape=umlLifeline'))).toHaveLength(2);
    expect(() => app.builders.getDraft(id)).toThrow(/Unknown draftId/);
  });
});
