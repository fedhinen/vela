// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// One MCP tool: name, description, input (a Zod shape) and a handler that calls
// a use case and formats its result as the tool's text. The registry
// (./registry.ts) lists them; ./server.ts registers them; ./contracts.ts
// generates the published tool contracts from the same list.
import type { z } from "zod";
import type { WrittenFile } from "#application/ports/index.ts";

/** What a handler returns: the result text, and the files it wrote. */
export interface ToolOutput {
  text: string;
  isError?: boolean;
  written?: readonly WrittenFile[];
}

export interface ToolDef {
  name: string;
  description: string;
  shape: z.ZodRawShape;
  run(args: Record<string, unknown>): Promise<ToolOutput>;
}

/** Define a tool; the handler's argument type is inferred from the shape. */
export function tool<S extends z.ZodRawShape>(name: string, description: string, shape: S, run: (args: z.infer<z.ZodObject<S>>) => Promise<ToolOutput> | ToolOutput): ToolDef {
  return { name, description, shape, run: async (args) => run(args as z.infer<z.ZodObject<S>>) };
}

export const text = (t: string, written?: readonly WrittenFile[]): ToolOutput => (written ? { text: t, written } : { text: t });
export const jsonText = (v: unknown): ToolOutput => ({ text: JSON.stringify(v, null, 2) });
export const errorOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
export const toolError = (e: unknown): ToolOutput => ({ text: `Error: ${errorOf(e)}`, isError: true });
export const failure = (t: string): ToolOutput => ({ text: t, isError: true });
