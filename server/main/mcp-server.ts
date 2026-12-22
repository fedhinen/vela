// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Entry point (bin, and the root mcp-server.js shim). With a command as the
// first argument this is the CLI (render, layout, …); otherwise the stdio MCP
// server.
// The only module that reads process.env and process.argv.
import { CLI_COMMANDS, runCli } from "#adapters/inbound/cli/cli.ts";
import { createMcpServer } from "#adapters/inbound/mcp/server.ts";
import { serveStdio } from "#adapters/inbound/mcp/stdio.ts";
import { compose } from "#main/compose.ts";

const argv = process.argv.slice(2);
const env = process.env;

if (CLI_COMMANDS.includes(argv[0])) {
  const { app, workspace } = compose({ env });
  process.exit(await runCli(argv, { app, workspace, stdout: process.stdout, stderr: process.stderr }));
} else {
  const { registry, pkg } = compose({ env });
  await serveStdio(createMcpServer({ registry, pkg }));
}
