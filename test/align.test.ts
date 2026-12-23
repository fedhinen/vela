// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// align(): icons onto shared axes, containers fitted and evened out, routes kept orthogonal.
import { describe, it, expect } from 'vitest';
import { align, followEnds } from '#domain/architecture/align.ts';

const base = () => ({
  icon: 48, pad: 24, padTop: 48, names: new Map(), routes: {} as Record<string, { x: number; y: number }[]>, ends: new Map<string, { source: string; target: string }>(),
});

describe('align', () => {
  it('puts almost-aligned icons on one axis, on the 10 px grid, and keeps the route straight', () => {
    const services = new Map([['a', { x: 0, y: 103 }], ['b', { x: 200, y: 117 }]]);
    const a = { ...base(), services, groups: new Map(), parentOf: new Map(), routes: { e: [{ x: 48, y: 120 }, { x: 200, y: 120 }] }, ends: new Map([['e', { source: 'a', target: 'b' }]]) };
    align(a);
    expect(services.get('a')!.y).toBe(services.get('b')!.y);
    expect(services.get('a')!.y % 10).toBe(0);
    const [p, q] = a.routes.e;
    expect(a.routes.e).toHaveLength(2);
    expect(p.y).toBe(q.y);
  });

  it('leaves icons more than SNAP apart where they are', () => {
    const services = new Map([['a', { x: 0, y: 100 }], ['b', { x: 200, y: 200 }]]);
    align({ ...base(), services, groups: new Map(), parentOf: new Map() });
    expect(services.get('b')!.y - services.get('a')!.y).toBe(100);
  });

  it('gives side-by-side siblings the same top and bottom, and fits the parent around them', () => {
    const services = new Map([['s1', { x: 40, y: 80 }], ['s2', { x: 240, y: 80 }]]);
    const groups = new Map([
      ['p', { x: 0, y: 0, w: 400, h: 200 }],
      ['g1', { x: 10, y: 30, w: 120, h: 120 }],
      ['g2', { x: 200, y: 30, w: 120, h: 160 }],
    ]);
    const parentOf = new Map([['s1', 'g1'], ['s2', 'g2'], ['g1', 'p'], ['g2', 'p']]);
    align({ ...base(), services, groups, parentOf });
    const g1 = groups.get('g1')!, g2 = groups.get('g2')!, p = groups.get('p')!;
    expect([g1.y, g1.h]).toEqual([g2.y, g2.h]);
    expect(p.y + p.h).toBeGreaterThanOrEqual(g2.y + g2.h + 24);
  });

  it('followEnds keeps a bent route orthogonal when its ends move', () => {
    const r = followEnds([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 100 }], { x: 0, y: 10 }, { x: 0, y: -10 });
    for (let i = 1; i < r.length; i++) expect(r[i].x === r[i - 1].x || r[i].y === r[i - 1].y).toBe(true);
    expect(r[0]).toEqual({ x: 0, y: 10 });
    expect(r[r.length - 1]).toEqual({ x: 100, y: 90 });
  });
});
