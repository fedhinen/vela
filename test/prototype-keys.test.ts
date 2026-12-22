// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Prototype keys as author/host input. A plain-object table indexed by
// "__proto__", "constructor", "toString", "hasOwnProperty" or "valueOf" would
// answer with Object.prototype's members; every lookup in the core must treat
// them as unknown keys (the miss value: null, undefined, the default, "").
import { describe, it, expect } from 'vitest';
import * as tones from '#domain/shared/tones.ts';
import * as groups from '#domain/providers/aws/groups.ts';
import * as icons from '#domain/providers/aws/services.ts';
import * as typedEntry from '#domain/typed/index.ts';
import { own, hasOwn, dict, dictOf, protoFree } from '#domain/shared/own.ts';
import { layoutSequence } from '#domain/layout/sequence.ts';
import { layoutFlow, flowActiveSet } from '#domain/layout/flow.ts';
import { validateDiagram } from '#domain/schemas/documents/architecture.ts';
import { resolveGroupsAndMembership } from '#domain/layout/membership.ts';
import { radialLayout, lcaContainer, ancestorsOf } from '#domain/layout/geometry.ts';
import { planCompoundLayout } from '#domain/layout/compound.ts';

const { toneColor, toneMeta, resolveToneColor, diagramToneColor, TONE_COLORS, TONE_META, DIAGRAM_TONES } = tones;
const { resolveVariant, variantKey, GROUP_VARIANTS, DEFAULT_VARIANT } = groups;
const { iconForService, iconForShape, withServiceIcon } = icons;
const { getDiagramType, validateTypedDiagram, describeTypedDiagram, DIAGRAM_TYPES } = typedEntry;

const KEYS = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'] as const;

describe('the own-property helper', () => {
  it('own / hasOwn / dict / dictOf / protoFree', () => {
    for (const k of KEYS) {
      expect(own({ a: 1 }, k), k).toBeUndefined();
      expect(hasOwn({ a: 1 }, k), k).toBe(false);
      expect(dict<number>()[k], k).toBeUndefined();
      expect(protoFree({ a: 1 } as Record<string, number>)[k], k).toBeUndefined();
      const d = dictOf([[k, 7]]);
      expect(d[k], k).toBe(7);
      expect(Object.keys(d)).toEqual([k]);
    }
    expect(own({ a: 1 }, 'a')).toBe(1);
    expect(own(null, 'a')).toBeUndefined();
    expect(protoFree({ a: 1 })).toEqual({ a: 1 });
  });
});

describe('every fixed lookup misses on prototype keys', () => {
  for (const k of KEYS) {
    it(`"${k}"`, () => {
      // tones
      expect(toneColor(k)).toBe(TONE_COLORS.accent);
      expect(toneMeta(k)).toBe(TONE_META.accent);
      expect(resolveToneColor(k)).toBe(TONE_COLORS.accent);
      expect(diagramToneColor(k)).toBe(DIAGRAM_TONES.info);
      // group variants (and aliases)
      expect(resolveVariant(k)).toBe(GROUP_VARIANTS[DEFAULT_VARIANT]);
      expect(variantKey(k)).toBe(DEFAULT_VARIANT);
      // icons
      expect(iconForService(k)).toBeNull();
      expect(iconForShape(k)).toBeNull();
      expect(withServiceIcon({ service: k }).icon).toBeUndefined();
      // typed registry
      expect(getDiagramType(k)).toBeNull();
      expect(validateTypedDiagram({ kind: k }).valid).toBe(false);
      expect(describeTypedDiagram({ kind: k, title: 'T' })).toBe('T');
    });
  }
});

describe('id maps built from author ids treat prototype keys as ordinary ids', () => {
  for (const k of KEYS) {
    it(`"${k}" as an id`, () => {
      // membership + layout primitives
      const { membership } = resolveGroupsAndMembership([{ id: k, service: 'AWS Lambda', parentId: 'g' }, { id: 'b', service: 'AWS Lambda' }], [{ id: 'g' }]);
      expect(membership[k]).toBe('g');
      expect(Object.keys(membership)).toEqual([k]);
      const byId = new Map([['g', { id: 'g' }]]);
      expect(ancestorsOf('x', {}, byId)).toEqual([]);
      expect(lcaContainer(k, 'x', {}, byId)).toBeNull();
      const radial = radialLayout([{ id: 'h' }, { id: 'x' }], [{ source: 'h', target: k }, { source: 'h', target: 'x' }]);
      expect(radial.every((n) => Number.isFinite(n.position.x))).toBe(true);
      // schema: a parent cycle check that is not fooled
      expect(validateDiagram({ services: [], connections: [], groups: [{ id: 'g', parent: k }] }).errors.some((e) => /cycle/.test(e))).toBe(false);
      // compound layout: a service with such an id is a root service; an edge to it is planned
      const plan = planCompoundLayout([{ id: k }, { id: 'b' }], [{ id: 'e', source: 'b', target: k }], {}, {});
      expect(plan.graph.children!.map((c) => c.id)).toEqual([k, 'b']);
      expect(plan.graph.edges).toHaveLength(1);
      // flow layout
      const L = layoutFlow({ nodes: [{ id: k, label: 'K' }, { id: 'b', label: 'B' }], edges: [{ id: 'e', from: k, to: 'b' }, { id: 'f', from: 'b', to: 'toString' === k ? 'valueOf' : 'toString' }] });
      expect(Number.isFinite(L.X[k]) && Number.isFinite(L.Y[k])).toBe(true);
      expect(L.layer.b).toBeGreaterThan(L.layer[k]);
      expect(L.edges.map((g) => g.id)).toEqual(['e']);
      expect([...flowActiveSet({ edges: [{ id: k, from: 'a', to: 'b' }] }, { edges: [k, 'constructor' === k ? 'valueOf' : 'constructor'] })!].sort()).toEqual(['a', 'b']);
      // sequence layout: tone tables and id maps
      const S = layoutSequence({ participants: [{ id: k, label: 'K' }, { id: 'b', label: 'B' }], events: [{ kind: 'message', id: k, from: k, to: 'b', label: 'x' }, { kind: 'message', id: 'm2', from: 'b', to: 'ghost', label: 'y' }], groups: [{ label: 'G', participants: [k], tone: k }] } as never, { tones: { info: '#000' } });
      expect(S.cx(0)).toBeLessThan(S.cx(1));
      expect(S.groupBoxes.every((g: { color?: unknown }) => typeof g.color !== 'function')).toBe(true);
    });
  }
});

describe('every exported table and registry misses on prototype keys', () => {
  // Plain-object tables exported by the entries (functions, arrays, Sets, Maps excluded).
  const tables = Object.entries({ ...tones, ...groups, ...icons, ...typedEntry })
    .filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Set) && !(v instanceof Map) && Object.getPrototypeOf(v) === Object.prototype);
  it('finds the tables', () => {
    const names = tables.map(([n]) => n);
    for (const n of ['TONE_COLORS', 'TONE_META', 'DIAGRAM_TONES', 'PLAYER_TONES', 'GROUP_VARIANTS', 'VARIANT_ALIASES', 'SERVICE_ICONS', 'SHAPE_ICONS', 'DIAGRAM_TYPES']) expect(names, n).toContain(n);
  });
  for (const [name, table] of tables) {
    it(`${name}: no table carries a prototype key, and an own-property lookup misses`, () => {
      for (const k of KEYS) {
        expect(hasOwn(table, k), `${name}.${k}`).toBe(false);
        expect(own(table as Record<string, unknown>, k), `${name}.${k}`).toBeUndefined();
      }
    });
  }
  it('the lookup functions over those tables return their miss value', () => {
    const lookups: [string, (k: string) => unknown, unknown][] = [
      ['toneColor', toneColor, TONE_COLORS.accent], ['toneMeta', toneMeta, TONE_META.accent], ['diagramToneColor', (k) => diagramToneColor(k), DIAGRAM_TONES.info],
      ['resolveVariant', resolveVariant, GROUP_VARIANTS[DEFAULT_VARIANT]], ['variantKey', variantKey, DEFAULT_VARIANT],
      ['iconForService', iconForService, null], ['iconForShape', iconForShape, null],
      ['getDiagramType', getDiagramType, null],
    ];
    for (const [name, fn, miss] of lookups) for (const k of KEYS) expect(fn(k), `${name}(${k})`).toEqual(miss);
    expect(Object.keys(DIAGRAM_TYPES)).toHaveLength(9);
  });
});
