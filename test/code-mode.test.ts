// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Code Mode end to end: the registry's tools as the `vela` connector of
// Cloudflare's durable runtime, scripts run in workerd (Miniflare) through
// bin/codemode-worker.js (built by pretest).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CodeModeRuntime, createCodeModeServer } from '#adapters/inbound/mcp/codemode/runtime.ts';
import { appFor } from './support/app.ts';

const { registry, pkg } = appFor();
const out = mkdtempSync(join(tmpdir(), 'codemode-'));
const runtime = new CodeModeRuntime({ root: pkg.root, tools: registry.tools, persistDir: join(out, 'state'), timeout: 3000 });
const client = new Client({ name: 'test', version: '1' });

type Res = { isError: boolean; text: string };
const call = async (name: string, args: Record<string, unknown>): Promise<Res> => {
  const r = await client.callTool({ name, arguments: args }) as { isError?: boolean; content: { text: string }[] };
  return { isError: !!r.isError, text: r.content[0].text };
};
const run = (code: string) => call('code', { code });
const result = (r: Res) => JSON.parse(r.text) as { executionId: string; result: unknown };

beforeAll(async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createCodeModeServer({ registry, pkg, runtime }).connect(b);
  await client.connect(a);
});
afterAll(async () => {
  await client.close();
  await runtime.dispose();
  rmSync(out, { recursive: true, force: true });
});

describe('code mode', () => {
  it('serves code + snippet tools with a short description', async () => {
    const { tools } = await client.listTools();
    expect(tools.map(t => t.name)).toEqual(['code', 'save_snippet', 'delete_snippet']);
    expect(tools[0].description!.length).toBeLessThan(3000);
  });

  it('discovers tools with codemode.search / describe', async () => {
    const r = await run(`async () => {
      const s = await codemode.search("sequence diagram");
      const d = await codemode.describe("vela.generate_sequence_diagram");
      return { paths: s.results.map(x => x.path), types: d.types };
    }`);
    expect(r.isError, r.text).toBe(false);
    const { paths, types } = result(r).result as { paths: string[]; types: string };
    expect(paths).toContain('vela.generate_sequence_diagram');
    expect(types).toContain('participants');
  }, 60_000);

  it('chains several tools in one script and writes the diagram', async () => {
    const outputPath = join(out, 'arch.drawio');
    const r = await run(`async () => {
      const shapes = await vela.list_shapes({ provider: "aws" });
      return await vela.auto_generate_diagram({ title: "T", outputPath: ${JSON.stringify(outputPath)},
        services: [{ id: "fn", service: "AWS Lambda", category: "compute" }, { id: "s3", service: "Amazon S3", category: "storage" }],
        connections: [{ id: "c", source: "fn", target: "s3" }] });
    }`);
    expect(r.isError, r.text).toBe(false);
    expect(existsSync(outputPath)).toBe(true);
  }, 60_000);

  it('validates tool arguments on the host', async () => {
    const r = await run(`async () => { try { await vela.list_shapes({ provider: "nope" }); return "no throw"; } catch (e) { return e.message; } }`);
    expect(result(r).result).toContain('Invalid arguments for list_shapes');
  }, 60_000);

  it('blocks the network', async () => {
    const r = await run(`async () => { try { await fetch("https://example.com"); return "reached"; } catch (e) { return "blocked"; } }`);
    expect(result(r).result).toBe('blocked');
  }, 60_000);

  it('returns script errors as errors', async () => {
    expect(await run(`async () => { throw new Error("boom"); }`)).toMatchObject({ isError: true, text: expect.stringContaining('boom') });
  }, 60_000);

  it('saves a snippet that survives a restart, then deletes it', async () => {
    const first = await run(`async () => (await vela.list_shapes({ provider: "k8s" })) ? "k8s ok" : "empty"`);
    expect(first.isError, first.text).toBe(false);
    expect(await call('save_snippet', { name: 'k8s-check', executionId: result(first).executionId, description: 'checks k8s shapes' })).toMatchObject({ isError: false });
    await runtime.dispose();
    const again = await run(`async () => { const s = await codemode.search("k8s"); return { found: s.results.some(x => x.path === "k8s-check" || x.name === "k8s-check"), out: await codemode.run("k8s-check") }; }`);
    expect(again.isError, again.text).toBe(false);
    expect(result(again).result).toMatchObject({ found: true, out: 'k8s ok' });
    expect(await call('delete_snippet', { name: 'k8s-check' })).toMatchObject({ isError: false });
    expect(await call('delete_snippet', { name: 'k8s-check' })).toMatchObject({ isError: true });
  }, 60_000);

  it('times out a script that never settles', async () => {
    expect(await run(`async () => { await new Promise(() => {}); }`)).toMatchObject({ isError: true, text: expect.stringContaining('timed out') });
  }, 60_000);

  it('stops a synchronous infinite loop and keeps serving', async () => {
    const t = Date.now();
    expect((await run(`async () => { while (true) {} }`)).isError).toBe(true);
    expect(Date.now() - t).toBeLessThan(15_000);
    expect(result(await run(`async () => 1 + 1`)).result).toBe(2);
  }, 60_000);
});
