// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Entry point (bin, and the root mcp-server.js shim): the stdio MCP server.
// The only module that reads process.env.
import { createMcpServer } from "#adapters/inbound/mcp/server.ts";
import { serveStdio } from "#adapters/inbound/mcp/stdio.ts";
import { compose } from "#main/compose.ts";

const { registry, pkg } = compose({ env: process.env });
await serveStdio(createMcpServer({ registry, pkg }));
