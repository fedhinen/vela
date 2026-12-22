// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// <name>.spec.json and the CLI (render / validate), through the real server
// (stdio) and process.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { execFileSync } from 'child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = resolve(__dirname, '..');
const archDataOf = (html: string): { layout?: { dock: string[] }; title?: string } => JSON.parse(html.match(/id="arch-data"[^>]*>([\s\S]*?)<\/script>/)![1]);
const spec = JSON.parse(readFileSync(join(ROOT, 'examples', 'serverless-api.json'), 'utf-8'));
let tmp: string;
let client: Client;
const textOf = (r: { content: unknown }) => (r.content as { text: string }[]).map(c => c.text).join('\n');

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'rfs-'));
  mkdirSync(join(tmp, 'layouts'));
  const env = { ...process.env, DIAGRAM_LAYOUTS_DIR: join(tmp, 'layouts'), DIAGRAM_COMPONENTS_DIR: join(tmp, 'none') } as Record<string, string>;
  client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, 'mcp-server.js')], env, stderr: 'ignore' }));
});
afterAll(async () => { await client.close(); rmSync(tmp, { recursive: true, force: true }); });

describe('spec.json', () => {
  it('is written next to the HTML by default', async () => {
    await client.callTool({ name: 'generate_html_diagram', arguments: { ...spec, outputPath: join(tmp, 'a.html') } });
    expect(existsSync(join(tmp, 'a.spec.json'))).toBe(true);
  });
  it('writeSpec:false skips it', async () => {
    await client.callTool({ name: 'generate_html_diagram', arguments: { ...spec, outputPath: join(tmp, 'c.html'), writeSpec: false } });
    expect(existsSync(join(tmp, 'c.spec.json'))).toBe(false);
    expect(existsSync(join(tmp, 'c.json'))).toBe(true);
  });
});

describe('CLI', () => {
  const env = () => ({ ...process.env, DIAGRAM_LAYOUTS_DIR: join(tmp, 'layouts') });
  it('render writes html, elements json and spec json', () => {
    const specFile = join(tmp, 'cli.json');
    writeFileSync(specFile, JSON.stringify(spec));
    const before = readFileSync(specFile, 'utf-8');
    const out = execFileSync(process.execPath, [join(ROOT, 'mcp-server.js'), 'render', specFile, '--layout', 'cost'], { env: env(), encoding: 'utf-8' });
    expect(out).toContain('(layout: cost)');
    for (const f of ['cli.html', 'cli.elements.json', 'cli.spec.json']) expect(existsSync(join(tmp, f))).toBe(true);
    // Regression: the elements JSON used to be written to cli.json — the INPUT.
    expect(readFileSync(specFile, 'utf-8')).toBe(before);
  });
  it('refuses an --out that would overwrite the input spec, and creates missing --out folders', () => {
    const specFile = join(tmp, 'keep.json');
    writeFileSync(specFile, JSON.stringify(spec));
    let code = 0, err = '';
    try { execFileSync(process.execPath, [join(ROOT, 'mcp-server.js'), 'render', specFile, '--out', join(tmp, 'keep.elements.html').replace('.elements.html', '.html').replace('keep.html', 'keep.json')], { env: env(), encoding: 'utf-8', stdio: 'pipe' }); } catch (e) { code = (e as { status: number }).status; err = String((e as { stderr: string }).stderr); }
    expect(code).toBe(1);
    expect(err).toMatch(/is the input spec/);
    expect(JSON.parse(readFileSync(specFile, 'utf-8')).title).toBe(spec.title);
    const deep = join(tmp, 'new', 'dir', 'x.html');
    execFileSync(process.execPath, [join(ROOT, 'mcp-server.js'), 'render', specFile, '--out', deep], { env: env(), encoding: 'utf-8' });
    expect(existsSync(deep)).toBe(true);
  });
  const run = (args: string[]) => {
    try { return { code: 0, out: execFileSync(process.execPath, [join(ROOT, 'mcp-server.js'), ...args], { env: env(), encoding: 'utf-8', stdio: 'pipe' }), err: '' }; }
    catch (e) { const x = e as { status: number; stdout: string; stderr: string }; return { code: x.status, out: String(x.stdout), err: String(x.stderr) }; }
  };
  it('unknown spec fields are reported (with their path), not silently dropped', () => {
    const f = join(tmp, 'unk.json');
    writeFileSync(f, JSON.stringify({ ...spec, colour: 'red', steps: [{ title: 's', nodes: [], bodyy: 'typo' }] }));
    const v = run(['validate', f]);
    expect(v.code).toBe(0);
    expect(v.out).toMatch(/unknown fields ignored.*colour, steps\.0\.bodyy/);
    const r = run(['render', f, '--out', join(tmp, 'unk.html')]);
    expect(r.out).toMatch(/unknown fields ignored.*colour/);
  });
  it('strict flags, JSON errors name the file, usage only on usage errors', () => {
    const f = join(tmp, 'flags.json');
    writeFileSync(f, JSON.stringify(spec));
    const bad = run(['render', f, '--oops']);
    expect(bad.code).toBe(1);
    expect(bad.err).toMatch(/unknown option --oops/);
    expect(bad.err).toContain('Usage:');
    expect(run(['render', f, '--layout']).err).toMatch(/--layout needs a value/);
    writeFileSync(join(tmp, 'broken.json'), '{nope');
    const j = run(['render', join(tmp, 'broken.json')]);
    expect(j.err).toMatch(/broken\.json: invalid JSON/);
    expect(j.err).not.toContain('Usage:');
  });
  it('fails with a message and exit code 1 on a bad command', () => {
    let code = 0;
    try { execFileSync(process.execPath, [join(ROOT, 'mcp-server.js'), 'validate', join(tmp, 'nope.json')], { env: env(), encoding: 'utf-8', stdio: 'pipe' }); } catch (e) { code = (e as { status: number }).status; }
    expect(code).toBe(1);
  });
});
