// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The core build keeps its pure vocabulary ONCE, in dist/index.js: the react and
// layout-engine entries import it from there (see tsup.config.js). Guard that
// every name they import is actually exported, and that the MCP's HTML players
// receive the shared layout + palette with no placeholder left behind.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join, relative, resolve, dirname } from 'path';
import * as core from '@aws-sample-live-diagram/core';

const DIST = join(__dirname, '../packages/diagram-core/dist');

/** Escape every RegExp metacharacter (backslash included). */
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function importsFrom(file: string, spec: string): string[] {
  const src = readFileSync(join(DIST, file), 'utf-8');
  const names: string[] = [];
  const re = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*"${escapeRegExp(spec)}"`, 'g');
  for (const m of src.matchAll(re)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/)[0];
      if (name) names.push(name);
    }
  }
  return names;
}

describe('core entries share one copy of the pure vocabulary', () => {
  for (const entry of ['layout-engine.js', 'typed.js']) {
    it(`${entry} imports only names dist/index.js exports`, () => {
      const names = importsFrom(entry, './index.js');
      expect(names.length).toBeGreaterThan(0);
      const missing = names.filter(n => !(n in core));
      expect(missing).toEqual([]);
    });
  }

  it('emits no hashed shared chunks', () => {
    const files = readFileSync(join(DIST, 'layout-engine.js'), 'utf-8').match(/from\s*"\.\/chunk-[^"]+"/g);
    expect(files).toBeNull();
  });
});

describe('the drawio generators take layout from the core', () => {
  const flow = { type: 'workflow', title: 'T', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b', label: '[ok]' }] };
  it('the sequence layout is the core one (same geometry in both renderers)', () => {
    const L = core.layoutSequence({ participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], events: [{ kind: 'message', id: 'm', from: 'a', to: 'b', label: 'hi' }] }, { tones: core.PLAYER_TONES });
    expect(L.evGeom[0]).toMatchObject({ shape: 'arrow', cls: 'msg', marker: 'ah' });
    expect(L.acts).toHaveLength(1);
  });
  it('the flow layout is the core one (same geometry in both renderers)', () => {
    const L = core.layoutFlow(flow, {});
    expect(L.W).toBeGreaterThan(0);
    expect(L.edges[0].label).toMatchObject({ w: expect.any(Number) });
  });
});

// The published MCP (npx, release tarball, git install) has no
// @aws-sample-live-diagram/core install and no build step: the entry is the
// committed esbuild bundle (dist/server/), which carries the core inside it.
// Every runtime file must be in package.json `files`, import only node
// built-ins, runtime dependencies or other shipped bundle files, and never the
// core by package name.
describe('the published MCP is self-contained', () => {
  const root = join(__dirname, '..');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
  const files: string[] = pkg.files;
  const shipped = (p: string) => files.some(g => g.endsWith('/') ? p.startsWith(g)
    : g.includes('*') ? new RegExp('^' + g.split('*').map(escapeRegExp).join('[^/]+') + '$').test(p) : p === g || p.startsWith(g + '/'));
  const walk = (d: string): string[] => readdirSync(join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  const bundle = walk('dist/server').filter(f => f.endsWith('.js'));
  // import … from 'x' · export … from 'x' · import 'x' · import('x') — statements only (the bundle's strings hold code samples).
  const SPEC = /(?:^|\n)\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
  const BUILTINS = ['fs', 'path', 'url', 'os', 'child_process', 'crypto', 'zlib', 'util', 'module', 'http'];

  it('the entry points are the shim and the bundle, and package.json points at them', () => {
    expect(readFileSync(join(root, 'mcp-server.js'), 'utf-8')).toBe('#!/usr/bin/env node\nimport "./dist/server/mcp-server.js";\n');
    expect(pkg.bin['sample-architecture-diagram-mcp-server']).toBe('mcp-server.js');
    expect(bundle).toEqual(expect.arrayContaining(['dist/server/mcp-server.js']));
    expect(readFileSync(join(root, 'dist/server/mcp-server.js'), 'utf-8').startsWith('#!/usr/bin/env node\n')).toBe(true);
  });
  it('every runtime file is shipped (and the old lib/ is gone)', () => {
    const runtime = ['mcp-server.js', ...bundle, 'schema/diagram.schema.json'];
    expect(runtime.filter(f => !shipped(f))).toEqual([]);
    expect(files.some(f => f.startsWith('lib') || f.startsWith('packages/'))).toBe(false);
  });
  it('the bundle never imports the core (or any source file) by name or path', () => {
    for (const f of bundle) {
      for (const m of readFileSync(join(root, f), 'utf-8').matchAll(SPEC)) {
        const spec = m[1] ?? m[2];
        expect(spec.startsWith('@aws-sample-live-diagram/core'), `${f}: ${spec}`).toBe(false);
        expect(spec.startsWith('#'), `${f}: ${spec}`).toBe(false);
        if (spec.startsWith('.')) {
          const target = relative(root, resolve(dirname(join(root, f)), spec));
          expect(target.startsWith('dist/server/') && bundle.includes(target), `${f}: ${spec}`).toBe(true);
        }
      }
    }
  });
  it('every bare package the bundle imports is a runtime dependency (or a node built-in)', () => {
    const deps = new Set(Object.keys(pkg.dependencies));
    const bare = new Set<string>();
    for (const f of bundle) for (const m of readFileSync(join(root, f), 'utf-8').matchAll(SPEC)) {
      const spec = m[1] ?? m[2];
      if (spec.startsWith('.')) continue;
      const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      if (!name.startsWith('node:') && !BUILTINS.includes(name)) bare.add(name);
    }
    expect([...bare].filter(n => !deps.has(n))).toEqual([]);
  });
  it('the plugin manifests carry the package version', () => {
    const v = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')).version;
    const plugin = JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf-8'));
    const market = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf-8'));
    expect([plugin.version, market.metadata?.version ?? v, ...market.plugins.map((x: { version: string }) => x.version)]).toEqual([v, v, ...market.plugins.map(() => v)]);
  });
});

// Icon catalogs + resolver are core vocabulary: every renderer resolves a
// `service` the same way the MCP does.
describe('core icons', () => {
  it('resolves exact, prefix-insensitive and i18n service names', async () => {
    const { iconForService, iconForShape, withServiceIcon, iconFilterKind } = await import('#core-src/domain/icons.ts');
    expect(iconForService('AWS Lambda')).toBe('Arch_AWS-Lambda_48.png');
    expect(iconForService('Lambda')).toBe('Arch_AWS-Lambda_48.png');
    expect(iconForService({ en: 'Amazon S3', pt: 'Amazon S3' })).toBe('Arch_Amazon-Simple-Storage-Service_48.png');
    expect(iconForService('Frontend (ECS Fargate)')).toBeNull();
    expect(iconForService('Frontend (ECS Fargate)', ['Arch_AWS-Fargate_48.png', 'Arch-Category_Containers_48.png'])).toBe('Arch_AWS-Fargate_48.png');
    expect(iconForShape('DMS')).toBe('Arch_AWS-Database-Migration-Service_48.png');
    expect(withServiceIcon({ id: 'a', service: 'AWS Lambda' }).icon).toBe('Arch_AWS-Lambda_48.png');
    expect(withServiceIcon({ id: 'a', service: 'AWS Lambda', icon: 'x.png' }).icon).toBe('x.png');
    expect([iconFilterKind('aws-icons/user.svg'), iconFilterKind('Res_User_48.png'), iconFilterKind('Res_Users_48.png')]).toEqual(['mono', 'mono', 'none']);
  });
  it('the built "." entry carries the icon vocabulary', async () => {
    const m = await import('../packages/diagram-core/dist/index.js');
    expect(Object.keys(m.SERVICE_ICONS).length).toBeGreaterThan(300);
    expect(typeof m.iconForService).toBe('function');
  });
});
