// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The domain, module by module: vocabulary invariants, membership, layout
// primitives, the flow and sequence layouts (properties: no overlaps,
// ordering, determinism), the AWS service catalog.
import { describe, it, expect } from 'vitest';
import { DIAGRAM_TONES, diagramToneColor } from '#domain/shared/tones.ts';
import { GROUP_VARIANTS, VARIANT_ALIASES, DEFAULT_VARIANT, resolveVariant, variantKey } from '#domain/providers/aws/groups.ts';
import { resolveGroupsAndMembership } from '#domain/layout/membership.ts';
import { DEFAULT_GEOMETRY, elkSpacing, elkGraphOptions, elkGroupPadding, groupDepth, ancestorsOf, lcaContainer } from '#domain/layout/geometry.ts';
import { layoutFlow } from '#domain/layout/flow.ts';
import { layoutSequence, sequenceHeadBoxW } from '#domain/layout/sequence.ts';
import { SERVICE_ICONS, SHAPE_ICONS } from '#domain/providers/aws/service-icons.ts';
import { iconForService } from '#domain/providers/aws/services.ts';

const HEX = /^#[0-9A-Fa-f]{6}$/;

describe('tones', () => {
  it('every diagram tone is a hex; a raw hex passes through; unknown tones fall back', () => {
    for (const [k, v] of Object.entries(DIAGRAM_TONES)) expect(v, k).toMatch(HEX);
    expect(diagramToneColor('teal')).toBe(DIAGRAM_TONES.teal);
    expect(diagramToneColor('#123456')).toBe('#123456');
    expect(diagramToneColor('nope')).toBe(DIAGRAM_TONES.info);
    expect(diagramToneColor('toString', '#000000')).toBe('#000000');
  });
});

describe('group variants', () => {
  it('every variant has a hex stroke and a draw.io group icon; every alias resolves to a variant', () => {
    for (const [k, v] of Object.entries(GROUP_VARIANTS)) { expect(v.stroke, k).toMatch(HEX); expect(v.grIcon, k).toMatch(/^group_/); }
    for (const [alias, target] of Object.entries(VARIANT_ALIASES)) { expect(GROUP_VARIANTS, alias).toHaveProperty(target); expect(variantKey(alias)).toBe(target); }
  });
  it('unknown or empty variants resolve to the default', () => {
    expect(variantKey('nope')).toBe(DEFAULT_VARIANT);
    expect(variantKey(undefined)).toBe(DEFAULT_VARIANT);
    expect(resolveVariant('nope')).toEqual(GROUP_VARIANTS[DEFAULT_VARIANT]);
    expect(resolveVariant('vpc')).toEqual(GROUP_VARIANTS.vpc);
  });
});

describe('membership', () => {
  const svc = (id: string, extra: Record<string, unknown> = {}) => ({ id, service: 'AWS Lambda', ...extra });
  it('explicit groups: services join by parentId or group; unknown parents are ignored', () => {
    const { groups, membership } = resolveGroupsAndMembership(
      [svc('a', { parentId: 'g' }), svc('b', { group: 'g' }), svc('c', { parentId: 'ghost' }), svc('d')],
      [{ id: 'g', variant: 'vpc' }]);
    expect(groups).toEqual([{ id: 'g', label: 'g', parent: undefined, variant: 'vpc', icon: undefined, pill: undefined, pillOverlay: undefined, pillSide: undefined }]);
    expect(membership).toEqual({ a: 'g', b: 'g' });
  });
  it('implicit tree from subnet; externals stay outside', () => {
    const { groups, membership } = resolveGroupsAndMembership([svc('pub', { subnet: 'public' }), svc('priv', { subnet: 'private' }), svc('free'), svc('users'), svc('ext-x'), svc('e', { external: true })]);
    expect(groups.map((g) => [g.id, g.parent ?? null])).toEqual([['aws-cloud', null], ['vpc', 'aws-cloud'], ['pub-sub', 'vpc'], ['priv-sub', 'vpc']]);
    expect(membership).toEqual({ pub: 'pub-sub', priv: 'priv-sub', free: 'aws-cloud' });
  });
  it('no services, no groups', () => {
    expect(resolveGroupsAndMembership([])).toEqual({ groups: [], membership: {} });
  });
});

describe('layout primitives', () => {
  it('geometry defaults', () => {
    expect(DEFAULT_GEOMETRY.nodeW).toBe(180);
  });
  it('elkSpacing scales and rounds; elkGraphOptions picks the direction', () => {
    expect(elkSpacing(1.5, { betweenLayers: 100, nodeNode: 33 })).toMatchObject({ 'elk.layered.spacing.nodeNodeBetweenLayers': '150', 'elk.spacing.nodeNode': '50' });
    expect(elkGraphOptions('LR')['elk.direction']).toBe('RIGHT');
    expect(elkGraphOptions('RADIAL')['elk.direction']).toBe('RIGHT');
    expect(elkGraphOptions('TB')['elk.direction']).toBe('DOWN');
    expect(elkGroupPadding({ elkGroupPad: 1, elkGroupPadTop: 2 })).toBe('[top=2,left=1,bottom=1,right=1]');
  });
  it('depth, ancestors and LCA; cycles terminate', () => {
    const byId = new Map([['a', { id: 'a' }], ['b', { id: 'b', parent: 'a' }], ['c', { id: 'c', parent: 'b' }], ['x', { id: 'x', parent: 'y' }], ['y', { id: 'y', parent: 'x' }]]);
    expect(groupDepth('c', byId)).toBe(2);
    expect(groupDepth('a', byId)).toBe(0);
    expect(Number.isFinite(groupDepth('x', byId))).toBe(true);
    const m = { s1: 'c', s2: 'b', s3: 'a', s4: 'x' };
    expect(ancestorsOf('s1', m, byId)).toEqual(['a', 'b', 'c']);
    expect(lcaContainer('s1', 's2', m, byId)).toBe('b');
    expect(lcaContainer('s1', 's3', m, byId)).toBe('a');
    expect(lcaContainer('s1', 'free', m, byId)).toBeNull();
    expect(ancestorsOf('s4', m, byId).length).toBeLessThanOrEqual(2);
  });
});

describe('flow layout', () => {
  const flow = {
    direction: 'TB',
    nodes: [{ id: 's', kind: 'start', label: 'Start' }, { id: 't', kind: 'task', label: 'Validate the request' }, { id: 'd', kind: 'decision', label: 'OK?' }, { id: 'y', kind: 'task', label: 'Approve' }, { id: 'n', kind: 'task', label: 'Reject' }, { id: 'e', kind: 'end', label: 'End' }],
    edges: [{ id: 'e1', from: 's', to: 't' }, { id: 'e2', from: 't', to: 'd' }, { id: 'e3', from: 'd', to: 'y', label: '[yes]' }, { id: 'e4', from: 'd', to: 'n', label: '[no]' }, { id: 'e5', from: 'y', to: 'e' }, { id: 'e6', from: 'n', to: 'e' }, { id: 'e7', from: 'n', to: 't', kind: 'back' }],
  };
  const boxes = (L: ReturnType<typeof layoutFlow>) => L.nodes.map((n) => ({ id: n.id, x0: L.X[n.id] - L.M[n.id].w / 2, y0: L.Y[n.id] - L.M[n.id].h / 2, x1: L.X[n.id] + L.M[n.id].w / 2, y1: L.Y[n.id] + L.M[n.id].h / 2 }));
  for (const direction of ['TB', 'LR']) {
    it(`${direction}: no two nodes overlap; everything inside W×H`, () => {
      const L = layoutFlow({ ...flow, direction });
      const b = boxes(L);
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
        const p = b[i], q = b[j];
        expect(p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1, `${p.id}/${q.id}`).toBe(false);
      }
      for (const x of b) { expect(x.x0).toBeGreaterThanOrEqual(0); expect(x.y0).toBeGreaterThanOrEqual(0); expect(x.x1).toBeLessThanOrEqual(L.W); expect(x.y1).toBeLessThanOrEqual(L.H); }
    });
    it(`${direction}: forward edges go down the layers; the back edge is marked`, () => {
      const L = layoutFlow({ ...flow, direction });
      for (const g of L.edges) {
        const e = g.edge;
        if (g.isBack) continue;
        expect(L.layer[e.to], `${e.from}->${e.to}`).toBeGreaterThan(L.layer[e.from]);
      }
      expect(L.edges.find((g) => g.id === 'e7')!.isBack).toBe(true);
      const k = direction === 'TB' ? 'Y' : 'X';
      expect(L[k].s).toBeLessThan(L[k].e);
    });
    it(`${direction}: deterministic, with a path for every edge`, () => {
      const a = layoutFlow({ ...flow, direction }), b = layoutFlow({ ...flow, direction });
      expect([a.X, a.Y, a.W, a.H, a.edges.map((g) => g.d)]).toEqual([b.X, b.Y, b.W, b.H, b.edges.map((g) => g.d)]);
      for (const g of a.edges) expect(g.d).toMatch(/^M/);
    });
  }
  it('labels get a label box; the bbox of a set is the union of its nodes', () => {
    const L = layoutFlow(flow);
    expect(L.edges.find((g) => g.id === 'e3')!.label).not.toBeNull();
    const bb = L.bboxOf(new Set(['s', 'e']));
    const b = boxes(L);
    const s = b.find((x) => x.id === 's')!, e = b.find((x) => x.id === 'e')!;
    expect(bb.x0).toBeLessThanOrEqual(Math.min(s.x0, e.x0) + 0.5);
    expect(bb.y1).toBeGreaterThanOrEqual(Math.max(s.y1, e.y1) - 0.5);
  });
  it('empty and null input', () => {
    expect(layoutFlow(null).nodes).toEqual([]);
    expect(layoutFlow({ nodes: [], edges: [] }).edges).toEqual([]);
  });
});

describe('sequence layout', () => {
  const seq = {
    participants: [{ id: 'u', label: 'User', actor: true }, { id: 'a', label: 'API', sub: 'Amazon API Gateway' }, { id: 'd', label: 'Table' }],
    events: [
      { kind: 'message', id: 'm1', from: 'u', to: 'a', label: 'POST /orders' },
      { kind: 'message', id: 'm2', from: 'a', to: 'd', label: 'PutItem', activate: true },
      { kind: 'message', id: 'm3', from: 'd', to: 'a', label: 'ok', arrow: 'reply', deactivate: true },
      { kind: 'note', id: 'n1', over: ['a', 'd'], label: 'one transaction' },
      { kind: 'message', id: 'm4', from: 'a', to: 'u', label: '201', arrow: 'reply' },
    ],
    fragments: [{ kind: 'opt', label: 'valid', startId: 'm2', endId: 'm3' }],
  };
  it('lifelines left to right in order; rows top to bottom in order', () => {
    const L = layoutSequence(seq as never);
    const xs = seq.participants.map((_, i) => L.cx(i));
    expect([...xs].sort((p, q) => p - q)).toEqual(xs);
    const ys = L.evGeom.map((g) => g.y);
    expect([...ys].sort((p, q) => p - q)).toEqual(ys);
    expect(L.W).toBeGreaterThan(xs[xs.length - 1]);
    expect(L.H).toBeGreaterThan(ys[ys.length - 1]);
  });
  it('reply messages are drawn as returns; the fragment spans its events', () => {
    const L = layoutSequence(seq as never);
    expect(L.evGeom[2].cls).toBe('ret');
    expect(L.evGeom[0].cls).toBe('msg');
    expect(L.frames.length).toBe(1);
  });
  it('deterministic; head boxes grow with the label', () => {
    expect(JSON.stringify(layoutSequence(seq as never).evGeom)).toBe(JSON.stringify(layoutSequence(seq as never).evGeom));
    expect(sequenceHeadBoxW({ label: 'A much longer participant label' })).toBeGreaterThan(sequenceHeadBoxW({ label: 'A' }));
  });
});

describe('icons', () => {
  it('catalog values are icon files', () => {
    for (const [k, v] of Object.entries(SERVICE_ICONS)) expect(v, k).toMatch(/\.(png|svg)$/);
    for (const [k, v] of Object.entries(SHAPE_ICONS)) expect(v, k).toMatch(/\.(png|svg)$/);
  });
  it('services resolve by canonical and short names; unknown names do not', () => {
    expect(iconForService('AWS Lambda')).toMatch(/Lambda/);
    expect(iconForService('Amazon Simple Storage Service')).toBe(iconForService('Amazon S3'));
    expect(iconForService('Totally Unknown Thing 123')).toBeNull();
    expect(iconForService(undefined)).toBeNull();
    expect(iconForService('Lambda')).toBe('Arch_AWS-Lambda_48.png');
    expect(iconForService({ en: 'Amazon S3', pt: 'Amazon S3' })).toBe('Arch_Amazon-Simple-Storage-Service_48.png');
    expect(iconForService('Frontend (ECS Fargate)')).toBeNull();
  });
});
