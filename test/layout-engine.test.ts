// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The core's application layer with fake ports: the layout use case over the
// LayoutEngine port.
import { describe, it, expect } from 'vitest';
import { createCompoundLayout } from '#domain/layout/engine.ts';
import { planCompoundLayout } from '#domain/layout/compound.ts';
import { elkLayout, compoundLayout, layoutWithFallback, elkLayoutEngine, dagreLayeredEngine } from '#domain/layout/engines/index.ts';
import { fakeLayeredEngine, fakeLayoutEngine } from './support/layout-fakes';

const svc = (id: string) => ({ id, data: { label: id.toUpperCase() } });
const nodes = ['a', 'b', 'c', 'd'].map(svc);
const edges = [{ id: 'ab', source: 'a', target: 'b' }, { id: 'bc', source: 'b', target: 'c' }, { id: 'cd', source: 'c', target: 'd' }];
const groups = [{ id: 'vpc', variant: 'vpc', label: 'VPC' }, { id: 'sub', variant: 'private-subnet', label: 'Private', parent: 'vpc' }];
const membership = { b: 'vpc', c: 'sub' };

describe('application/layout — createCompoundLayout over the LayoutEngine port', () => {
  it('hands the planned graph to the engine and reads its answer back', async () => {
    const fake = fakeLayoutEngine();
    const { elkLayout: lay } = createCompoundLayout({ engine: fake.engine, fallback: fakeLayeredEngine().engine });
    const res = await lay(nodes, edges, membership, { direction: 'TB', groups });
    expect(fake.graphs).toHaveLength(1);
    expect(fake.graphs[0]).toEqual(planCompoundLayout(nodes, edges, membership, { direction: 'TB', groups }).graph);
    expect(res.nodes.map((n) => n.id)).toEqual(['vpc', 'sub', 'a', 'b', 'c', 'd']);
    for (const e of edges) expect(res.edgePaths[e.id]?.length, e.id).toBeGreaterThanOrEqual(2);
    // Absolute positions: a service inside the subnet sits inside the subnet's box.
    const sub = res.nodes.find((n) => n.id === 'sub')!, c = res.nodes.find((n) => n.id === 'c')!;
    expect(c.position.x).toBeGreaterThanOrEqual(sub.position.x);
    expect(c.position.y).toBeGreaterThanOrEqual(sub.position.y);
  });
  it('falls back to the layered engine when the compound one rejects (nodes only, no edge paths)', async () => {
    const compound = fakeLayoutEngine({ reject: true }), layered = fakeLayeredEngine();
    const { layoutWithFallback: lay } = createCompoundLayout({ engine: compound.engine, fallback: layered.engine });
    const res = await lay(nodes, edges, membership, { direction: 'LR', groups });
    expect(compound.graphs).toHaveLength(1);
    expect(layered.graphs).toHaveLength(1);
    expect(res.edgePaths).toEqual({});
    expect(res.nodes.map((n) => n.id)).toEqual(['vpc', 'sub', 'a', 'b', 'c', 'd']);
  });
  it('the layered graph: groups first as 1×1 compound parents, then services; edges only between known nodes', () => {
    const layered = fakeLayeredEngine();
    const { compoundLayout: lay } = createCompoundLayout({ engine: fakeLayoutEngine().engine, fallback: layered.engine });
    lay(nodes, [...edges, { id: 'x', source: 'a', target: 'ghost' }], membership, { direction: 'LR', groups });
    const g = layered.graphs[0];
    expect(g.compound).toBe(true);
    expect(g.options.rankdir).toBe('LR');
    expect(g.nodes.map((n) => [n.id, n.parent ?? null, n.width])).toEqual([['vpc', null, 1], ['sub', 'vpc', 1], ['a', null, 180], ['b', 'vpc', 180], ['c', 'sub', 180], ['d', null, 180]]);
    expect(g.edges.map((e) => `${e.source}>${e.target}`)).toEqual(['a>b', 'b>c', 'c>d']);
  });
  it('RADIAL without groups is placed without calling any engine', async () => {
    const compound = fakeLayoutEngine(), layered = fakeLayeredEngine();
    const api = createCompoundLayout({ engine: compound.engine, fallback: layered.engine });
    const a = await api.elkLayout(nodes, edges, {}, { direction: 'RADIAL' });
    const b = api.compoundLayout(nodes, edges, {}, { direction: 'RADIAL' });
    expect(compound.graphs).toHaveLength(0);
    expect(layered.graphs).toHaveLength(0);
    expect(a.edgePaths).toEqual({});
    expect(a.nodes).toEqual(b);
  });
  it('the ./layout-engine entry is createCompoundLayout over the elk and dagre adapters', async () => {
    const own = createCompoundLayout({ engine: elkLayoutEngine, fallback: dagreLayeredEngine });
    const opts = { direction: 'LR', groups };
    expect(await elkLayout(nodes, edges, membership, opts)).toEqual(await own.elkLayout(nodes, edges, membership, opts));
    expect(compoundLayout(nodes, edges, membership, opts)).toEqual(own.compoundLayout(nodes, edges, membership, opts));
    expect(await layoutWithFallback(nodes, edges, membership, opts)).toEqual(await own.layoutWithFallback(nodes, edges, membership, opts));
  });
});
