// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The published package: the bundle is self-contained, and the .drawio
// generators take their geometry from the domain layouts.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { layoutSequence } from '#domain/layout/sequence.ts';
import { layoutFlow } from '#domain/layout/flow.ts';

describe('the drawio generators take layout from the domain', () => {
  const flow = { type: 'workflow', title: 'T', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b', label: '[ok]' }] };
  it('the sequence layout places messages and activations', () => {
    const L = layoutSequence({ participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], events: [{ kind: 'message', id: 'm', from: 'a', to: 'b', label: 'hi' }] }, {});
    expect(L.evGeom[0]).toMatchObject({ shape: 'arrow', cls: 'msg', marker: 'ah' });
    expect(L.acts).toHaveLength(1);
  });
  it('the flow layout sizes the canvas and the edge labels', () => {
    const L = layoutFlow(flow, {});
    expect(L.W).toBeGreaterThan(0);
    expect(L.edges[0].label).toMatchObject({ w: expect.any(Number) });
  });
});

// The published MCP is one esbuild bundle (dist/mcp-server.js, built by
// `npm install` / pretest). It must be shipped by package.json `files` and
// import only node built-ins or runtime dependencies.
describe('the published MCP is self-contained', () => {
  const root = join(__dirname, '..');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
  const bundle = ['dist/mcp-server.js'];
  // import … from 'x' · export … from 'x' · import 'x' · import('x') — statements only (the bundle's strings hold code samples).
  const SPEC = /(?:^|\n)\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;
  const BUILTINS = ['fs', 'path', 'url', 'os', 'child_process', 'crypto', 'zlib', 'util', 'module', 'http'];

  it('bin and the plugin point at the bundle, which is shipped and starts with a shebang', () => {
    expect(pkg.bin['vela-diagram-mcp']).toBe('dist/mcp-server.js');
    expect(JSON.parse(readFileSync(join(root, '.mcp.json'), 'utf-8')).mcpServers['vela-diagram'].args).toEqual(['${CLAUDE_PLUGIN_ROOT}/dist/mcp-server.js']);
    expect(pkg.files).toContain('dist/');
    expect(pkg.files.some((f: string) => f.startsWith('src'))).toBe(false);
    expect(readFileSync(join(root, 'dist/mcp-server.js'), 'utf-8').startsWith('#!/usr/bin/env node\n')).toBe(true);
  });
  it('the bundle never imports a source file by alias or path', () => {
    for (const f of bundle) for (const m of readFileSync(join(root, f), 'utf-8').matchAll(SPEC)) {
      const spec = m[1] ?? m[2];
      expect(spec.startsWith('#') || spec.startsWith('.'), `${f}: ${spec}`).toBe(false);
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
