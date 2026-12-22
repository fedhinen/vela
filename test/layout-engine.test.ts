// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The core's application layer with fake ports: the layout use case over the
// LayoutEngine port.
import { describe, it, expect } from 'vitest';
import { createCompoundLayout } from '#domain/layout/engine.ts';
import { planCompoundLayout } from '#domain/layout/compound.ts';
import { elkLayout, elkLayoutEngine } from '#domain/layout/engines/index.ts';
import { fakeLayoutEngine } from './support/layout-fakes';

const svc = (id: string) => ({ id, data: { label: id.toUpperCase() } });
const nodes = ['a', 'b', 'c', 'd'].map(svc);
const edges = [{ id: 'ab', source: 'a', target: 'b' }, { id: 'bc', source: 'b', target: 'c' }, { id: 'cd', source: 'c', target: 'd' }];
const groups = [{ id: 'vpc', variant: 'vpc', label: 'VPC' }, { id: 'sub', variant: 'private-subnet', label: 'Private', parent: 'vpc' }];
const membership = { b: 'vpc', c: 'sub' };

describe('application/layout — createCompoundLayout over the LayoutEngine port', () => {
  it('hands the planned graph to the engine and reads its answer back', async () => {
    const fake = fakeLayoutEngine();
    const { elkLayout: lay } = createCompoundLayout({ engine: fake.engine });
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
  it('the engines entry is createCompoundLayout over the elk adapter', async () => {
    const own = createCompoundLayout({ engine: elkLayoutEngine });
    const opts = { direction: 'LR', groups };
    expect(await elkLayout(nodes, edges, membership, opts)).toEqual(await own.elkLayout(nodes, edges, membership, opts));
  });
});
