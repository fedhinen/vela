// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Workflow / dataflow / lifecycle → .drawio (server/domain/flow/drawio-flow.ts).
import { describe, it, expect } from 'vitest';
import { generateFlowDrawio } from '#domain/flow/drawio-flow.ts';
import type { FlowDrawioInput } from '#domain/flow/drawio-flow.ts';
import { drawioCells, findAll } from './support/xml';

const cellsOf = (input: FlowDrawioInput) => {
  const cells = drawioCells(generateFlowDrawio(input));
  const byId = Object.fromEntries(cells.map(c => [c.attrs.id, c]));
  return { cells, byId, style: (id: string) => byId[id].attrs.style };
};

const DOCS: FlowDrawioInput[] = [
  {
    type: 'workflow', title: 'Order flow',
    nodes: [
      { id: 'start', label: 'Start', kind: 'start' }, { id: 'check', label: 'Valid?', kind: 'decision' },
      { id: 'sub', label: 'Bill', kind: 'subprocess' }, { id: 'wait', label: '2 days', kind: 'wait' },
      { id: 'do', label: 'Ship' }, { id: 'end', label: 'Done', kind: 'end' },
    ],
    edges: [
      { id: 'e1', from: 'start', to: 'check' }, { id: 'e2', from: 'check', to: 'sub', label: '[ok]', kind: 'branch' },
      { id: 'e3', from: 'sub', to: 'wait' }, { id: 'e4', from: 'wait', to: 'do', kind: 'async' },
      { id: 'e5', from: 'do', to: 'end' }, { id: 'e6', from: 'check', to: 'start', label: '[retry]', kind: 'back' },
    ],
  },
  {
    type: 'dataflow', title: 'DFD', direction: 'LR',
    nodes: [{ id: 'user', label: 'User', kind: 'external' }, { id: 'p', label: 'Validate' }, { id: 'db', label: 'Orders', kind: 'datastore' }],
    edges: [{ id: 'f1', from: 'user', to: 'p', label: 'order.json' }, { id: 'f2', from: 'p', to: 'db', label: 'row' }],
  },
  {
    type: 'lifecycle', title: 'States',
    nodes: [{ id: 'i', label: '', kind: 'initial' }, { id: 's', label: 'Open' }, { id: 'c', label: '?', kind: 'choice' }, { id: 'f', label: '', kind: 'final' }],
    edges: [{ id: 't1', from: 'i', to: 's' }, { id: 't2', from: 's', to: 'c' }, { id: 't3', from: 'c', to: 'f' }, { id: 't4', from: 's', to: 's', label: 'tick' }],
  },
];

describe('generateFlowDrawio', () => {
  for (const doc of DOCS) {
    it(`${doc.type}: valid XML with one cell per node and per edge (+ title)`, () => {
      const { cells } = cellsOf(doc);
      expect(cells.filter(c => c.attrs.vertex && c.attrs.id.startsWith('n-'))).toHaveLength(doc.nodes.length);
      expect(cells.filter(c => c.attrs.edge)).toHaveLength(doc.edges.length);
      expect(cells.find(c => c.attrs.id === 'title')!.attrs.value).toContain(doc.title);
      // every edge points at node cells
      const ids = new Set(cells.map(c => c.attrs.id));
      for (const e of cells.filter(c => c.attrs.edge)) expect(ids.has(e.attrs.source) && ids.has(e.attrs.target)).toBe(true);
    });
  }

  it('gives each node kind its draw.io figure (default kind per type)', () => {
    const wf = cellsOf(DOCS[0]);
    expect(wf.style('n-start')).toContain('ellipse;');
    expect(wf.style('n-end')).toContain('ellipse;');
    expect(wf.style('n-check')).toContain('rhombus;');
    expect(wf.style('n-sub')).toContain('shape=process;');
    expect(wf.style('n-wait')).toContain('shape=delay;');
    expect(wf.style('n-do')).toContain('rounded=1;'); // default task
    const df = cellsOf(DOCS[1]);
    expect(df.style('n-user')).toContain('rounded=0;strokeWidth=3;');
    expect(df.style('n-db')).toContain('shape=cylinder3;');
    expect(df.style('n-p')).toContain('rounded=1;');
    const lc = cellsOf(DOCS[2]);
    expect(lc.style('n-i')).toMatch(/^.*ellipse;fillColor=#000000/);
    expect(lc.style('n-f')).toContain('shape=doubleEllipse;');
    expect(lc.style('n-c')).toContain('rhombus;');
  });

  it('styles edges by kind: back dashed, async open arrow, flow/branch solid', () => {
    const wf = cellsOf(DOCS[0]);
    expect(wf.style('e-e6')).toContain('dashed=1;');
    expect(wf.style('e-e4')).toContain('endArrow=open;');
    expect(wf.style('e-e1')).toContain('endArrow=block;');
    expect(wf.style('e-e2')).not.toContain('dashed=1;');
    expect(wf.byId['e-e2'].attrs.value).toBe('[ok]');
  });

  it('routes back edges right and layer-skipping edges left, outside the nodes', () => {
    const xml = generateFlowDrawio({
      type: 'workflow', title: 'T',
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
      edges: [{ id: 'ab', from: 'a', to: 'b' }, { id: 'bc', from: 'b', to: 'c' }, { id: 'ac', from: 'a', to: 'c' }, { id: 'ca', from: 'c', to: 'a', kind: 'back' }],
    });
    const cells = drawioCells(xml);
    const boxes = cells.filter(c => c.attrs.id.startsWith('n-')).map(c => findAll(c, 'mxGeometry')[0].attrs);
    const right = Math.max(...boxes.map(g => +g.x + +g.width)), left = Math.min(...boxes.map(g => +g.x));
    const xs = (id: string) => findAll(cells.find(c => c.attrs.id === `e-${id}`)!, 'mxPoint').filter(p => !p.attrs.as).map(p => +p.attrs.x);
    expect(xs('ca').length).toBe(2);
    expect(Math.min(...xs('ca'))).toBeGreaterThan(right);
    expect(Math.max(...xs('ac'))).toBeLessThan(left);
    expect(xs('ab')).toEqual([]);
  });

  it('skips edges to unknown nodes', () => {
    const { cells } = cellsOf({ type: 'workflow', title: 'T', nodes: [{ id: 'a', label: 'A' }], edges: [{ id: 'x', from: 'a', to: 'ghost' }] });
    expect(cells.filter(c => c.attrs.edge)).toHaveLength(0);
  });
});
