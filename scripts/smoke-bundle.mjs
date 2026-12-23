#!/usr/bin/env node
// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Smoke test of the built bundle (bin/) with runtime dependencies only — what
// a user gets from `npx github:fedhinen/vela` on any supported Node (package.json engines). Starts the stdio server, lists
// the tools and renders one architecture and one sequence diagram (.drawio). Exits non-zero on any failure.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { execSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_TOOLS = 11;
const out = mkdtempSync(join(tmpdir(), "diagram-smoke-"));
const fail = (msg) => { console.error(`smoke: ${msg}`); process.exitCode = 1; };

const client = new Client({ name: "smoke", version: "1" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, "bin", "vela-mcp.js")], stderr: "inherit" }));
try {
  const { tools } = await client.listTools();
  if (tools.length !== EXPECTED_TOOLS) fail(`expected ${EXPECTED_TOOLS} tools, got ${tools.length}`);
  const calls = [
    ["arch.drawio", "auto_generate_diagram", { title: "Smoke", services: [{ id: "fn", service: "AWS Lambda", shape: "lambda", category: "compute" }, { id: "s3", service: "Amazon S3", shape: "s3", category: "storage" }], connections: [{ id: "c", source: "fn", target: "s3" }] }],
    ["seq.drawio", "generate_sequence_diagram", { title: "Smoke", participants: [{ id: "a", label: "A" }, { id: "b", label: "B" }], events: [{ kind: "message", id: "e", from: "a", to: "b", label: "call" }] }],
  ];
  for (const [file, name, args] of calls) {
    const outputPath = join(out, file);
    const r = await client.callTool({ name, arguments: { ...args, outputPath } });
    if (r.isError || !existsSync(outputPath)) fail(`${name} did not write ${file}: ${JSON.stringify(r.content).slice(0, 300)}`);
  }
  if (!process.exitCode) console.log(`smoke: ok on Node ${process.version} (${tools.length} tools, 2 renders)`);
} finally {
  await client.close();
  rmSync(out, { recursive: true, force: true });
}

// Code mode: one `code` call through workerd, started outside the package (as
// npx does), then no workerd may outlive the server.
const workerds = () => { try { return execSync("pgrep -f workerd", { encoding: "utf8" }).trim().split("\n").filter(Boolean).length; } catch { return 0; } };
const before = workerds();
const cm = new Client({ name: "smoke", version: "1" });
await cm.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, "bin", "vela-mcp.js")], cwd: tmpdir(), env: { ...process.env, VELA_CODE_MODE: "1", VELA_CODEMODE_DIR: join(out, "codemode") }, stderr: "inherit" }));
try {
  const r = await cm.callTool({ name: "code", arguments: { code: "async () => (await vela.list_shapes({ provider: 'k8s' })) ? 'ok' : 'empty'" } });
  if (r.isError || JSON.parse(r.content[0].text).result !== "ok") fail(`code mode: ${JSON.stringify(r.content).slice(0, 300)}`);
} finally {
  await cm.close();
}
await new Promise((r) => setTimeout(r, 2000));
if (workerds() > before) fail("code mode: workerd still running after the server closed");
if (!process.exitCode) console.log("smoke: code mode ok");
rmSync(out, { recursive: true, force: true });
