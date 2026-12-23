// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Entry point (bin, bundled to bin/vela-mcp.js): the stdio MCP server.
// The only module that reads process.env. VELA_CODE_MODE=1 serves Code Mode
// instead (one `code` tool over every tool, sandboxed in workerd); its
// snippets live in VELA_CODEMODE_DIR (default $XDG_DATA_HOME/vela/codemode,
// i.e. ~/.local/share/vela/codemode).
import { homedir } from "node:os";
import { join } from "node:path";
import { createMcpServer } from "#adapters/inbound/mcp/server.ts";
import { serveStdio } from "#adapters/inbound/mcp/stdio.ts";
import { CodeModeRuntime, createCodeModeServer } from "#adapters/inbound/mcp/codemode/runtime.ts";
import { compose } from "./compose.ts";

const { registry, pkg } = compose({ env: process.env });
if (process.env.VELA_CODE_MODE === "1") {
  const runtime = new CodeModeRuntime({ root: pkg.root, tools: registry.tools, persistDir: process.env.VELA_CODEMODE_DIR || join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "vela", "codemode") });
  // The workerd child keeps the process alive: leave when the client closes stdin.
  // shortcut: a SIGKILLed server leaves workerd running (no parent-death signal in Node); add a reaper if clients do that.
  process.stdin.once("end", () => void runtime.dispose().finally(() => process.exit(0)));
  await serveStdio(createCodeModeServer({ registry, pkg, runtime }));
} else {
  await serveStdio(createMcpServer({ registry, pkg }));
}
