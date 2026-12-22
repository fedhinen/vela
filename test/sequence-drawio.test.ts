// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// UML sequence → .drawio (server/domain/sequence/drawio-sequence.ts).
import { describe, it, expect } from 'vitest';
import { generateSequenceDrawio } from '#domain/sequence/drawio-sequence.ts';
import type { SequenceDrawioInput } from '#domain/sequence/drawio-sequence.ts';
import { drawioCells, findAll, parseXml } from './support/xml';

const SEQ: SequenceDrawioInput = {
  title: 'Checkout & pay',
  participants: [
    { id: 'u', label: 'User', actor: true },
    { id: 'api', label: 'API <edge>', stereotype: 'boundary' },
    { id: 'db', label: 'DB', sub: 'orders' },
  ],
  events: [
    { kind: 'message', id: 'm1', from: 'u', to: 'api', label: 'POST /pay' },
    { kind: 'message', id: 'm2', from: 'api', to: 'api', label: 'validate' },
    { kind: 'message', id: 'm3', from: 'api', to: 'db', label: 'insert', arrow: 'async' },
    { kind: 'note', id: 'n1', over: ['api', 'db'], label: 'idempotent' },
    { kind: 'message', id: 'm4', from: 'db', to: 'api', label: 'ok', arrow: 'reply' },
    { kind: 'message', id: 'm5', from: 'api', to: 'u', label: '200', arrow: 'reply' },
  ],
  fragments: [{ kind: 'alt', label: 'valid', startId: 'm3', endId: 'm5', dividers: [{ beforeId: 'm5', label: 'else' }] }],
  groups: [{ label: 'Backend', participants: ['api', 'db'] }],
};

describe('generateSequenceDrawio', () => {
  const xml = generateSequenceDrawio(SEQ);
  const cells = drawioCells(xml);
  const byId = Object.fromEntries(cells.map(c => [c.attrs.id, c]));

  it('is valid XML with a single page named after the title', () => {
    expect(findAll(parseXml(xml), 'diagram').map(d => d.attrs.name)).toEqual(['Checkout & pay']);
  });

  it('draws one lifeline per participant (actor as umlActor)', () => {
    const lifelines = cells.filter(c => c.attrs.style.includes('shape=umlLifeline'));
    expect(lifelines.map(c => c.attrs.id)).toEqual(['p-u', 'p-api', 'p-db']);
    expect(byId['p-u'].attrs.style).toContain('participant=umlActor');
    expect(byId['p-api'].attrs.value).toContain('«boundary»');
    expect(byId['p-api'].attrs.value).toContain('API &lt;edge&gt;');
  });

  it('draws every message as an edge with the UML arrowhead of its kind', () => {
    const msgs = cells.filter(c => c.attrs.edge);
    expect(msgs.map(c => c.attrs.id)).toEqual(['ev-m1', 'ev-m2', 'ev-m3', 'ev-m4', 'ev-m5']);
    expect(byId['ev-m1'].attrs.style).toContain('endArrow=block;');
    expect(byId['ev-m3'].attrs.style).toContain('endArrow=open;');
    expect(byId['ev-m4'].attrs.style).toContain('dashed=1;');
    // the self-message returns through two waypoints
    expect(findAll(byId['ev-m2'], 'mxPoint').length).toBe(4);
  });

  it('draws the note, the fragment with its guard and divider, the group and activations', () => {
    expect(byId['ev-n1'].attrs.style).toContain('shape=note');
    expect(byId['frag-0'].attrs.style).toContain('shape=umlFrame');
    expect(byId['frag-0'].attrs.value).toBe('alt');
    expect(byId['frag-0-guard'].attrs.value).toBe('[valid]');
    expect(byId['frag-0-div-0'].attrs.value).toBe('[else]');
    expect(byId['grp-0'].attrs.value).toBe('Backend');
    expect(cells.some(c => c.attrs.id.startsWith('act-'))).toBe(true);
  });

  it('accounts for every cell', () => {
    const acts = cells.filter(c => c.attrs.id.startsWith('act-')).length;
    // title + 3 lifelines + 5 messages + 1 note + frame/guard/divider + group + activations
    expect(cells.length).toBe(1 + 3 + 5 + 1 + 3 + 1 + acts);
  });
});
