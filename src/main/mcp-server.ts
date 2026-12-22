// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Entry point (bin, bundled to dist/mcp-server.js): the stdio MCP server.
// The only module that reads process.env.
import { createMcpServer } from "#adapters/inbound/mcp/server.ts";
import { serveStdio } from "#adapters/inbound/mcp/stdio.ts";
import { compose } from "./compose.ts";

const { registry, pkg } = compose({ env: process.env });
await serveStdio(createMcpServer({ registry, pkg }));
