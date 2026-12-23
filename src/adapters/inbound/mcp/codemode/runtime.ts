// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Code Mode (Cloudflare's @cloudflare/codemode durable runtime): the agent
// writes a JS async arrow function that calls the server's tools as
// `vela.<tool>(args)`, discovers them with codemode.search/describe and reuses
// saved scripts with codemode.run. The script runs in workerd (Miniflare,
// ./worker.ts); this is the Node side: it starts Miniflare once, answers the
// sandbox's tool calls with the registry, and serves the MCP tools.
import { dirname, join } from "node:path";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Miniflare } from "miniflare";
import type { PackageInfo } from "#application/ports/index.ts";
import { toolInputSchema } from "#adapters/inbound/mcp/contracts.ts";
import type { ToolRegistry } from "#adapters/inbound/mcp/registry.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";
import type { HostAnswer, HostCall, OpRequest, ToolDescriptor } from "./protocol.ts";

type Op = OpRequest extends infer R ? R extends unknown ? Omit<R, "tools" | "timeout"> : never : never;

/** A tool's text result as the sandbox sees it: JSON parsed when it is JSON. */
async function callTool(t: ToolDef | undefined, args: unknown): Promise<HostAnswer> {
  if (!t) return { error: "Unknown tool" };
  // The sandbox is untrusted input: validate (and default) like the MCP SDK does.
  const parsed = z.object(t.shape).safeParse(args ?? {});
  if (!parsed.success) return { error: `Invalid arguments for ${t.name}: ${z.prettifyError(parsed.error)}` };
  try {
    const out = await t.run(parsed.data);
    if (out.isError) return { error: out.text };
    try { return { result: JSON.parse(out.text) }; } catch { return { result: out.text }; }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export class CodeModeRuntime {
  readonly #script: string;
  readonly #persist: string;
  readonly #timeout: number;
  readonly #tools: Map<string, ToolDef>;
  readonly #descriptors: ToolDescriptor[];
  #mf?: Promise<Miniflare>;

  /**
   * `root`: the package root (bin/codemode-worker.js); `persistDir`: where the
   * snippets and the execution log live; `timeout`: ms per script.
   */
  constructor({ root, tools, persistDir, timeout = 60_000 }: { root: string; tools: readonly ToolDef[]; persistDir: string; timeout?: number }) {
    this.#script = join(root, "bin", "codemode-worker.js");
    this.#persist = persistDir;
    this.#timeout = timeout;
    this.#tools = new Map(tools.map((t) => [t.name, t]));
    this.#descriptors = tools.map((t) => ({ name: t.name, description: t.description, inputSchema: toolInputSchema(t) as Record<string, unknown> }));
  }

  #miniflare(): Promise<Miniflare> {
    return (this.#mf ??= import("miniflare").then(({ Miniflare, Response, convertV4MiniflareOptions }) => new Miniflare({ ...convertV4MiniflareOptions({
      modules: true,
      scriptPath: this.#script,
      // Module names must stay inside modulesRoot (else workerd refuses a path outside the cwd).
      modulesRoot: dirname(this.#script),
      compatibilityDate: "2026-12-01",
      workerLoaders: { LOADER: {} },
      durableObjects: { CODEMODE: { className: "VelaCodemode", useSQLite: true } },
      // stdout is the MCP stream: workerd's logs go to stderr.
      handleStructuredLogs: ({ level, message }) => process.stderr.write(`[codemode ${level}] ${message}\n`),
      serviceBindings: {
        HOST: async (req: InstanceType<typeof Request>) => {
          const { name, args } = (await req.json()) as HostCall;
          return Response.json(await callTool(this.#tools.get(name), args));
        },
      },
    }),
    // Snippets and the execution log (Durable Object SQLite) survive restarts.
    resourcePersistencePath: this.#persist })));
  }

  /** One operation of the durable runtime (never throws). */
  async #op(op: Op): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
    const body: OpRequest = { ...op, tools: this.#descriptors, timeout: this.#timeout };
    const mf = this.#miniflare();
    const run = (async () => {
      const res = await (await mf).dispatchFetch("http://sandbox/", { method: "POST", body: JSON.stringify(body) });
      const text = await res.text();
      return res.ok ? { ok: true as const, value: JSON.parse(text) as unknown } : { ok: false as const, error: `sandbox: HTTP ${res.status} ${text}` };
    })();
    // The in-sandbox timeout cannot stop synchronous code: past it (plus a
    // margin), kill workerd; the next call starts a fresh one.
    let timer: NodeJS.Timeout | undefined;
    const watchdog = new Promise<"timeout">((resolve) => { timer = setTimeout(() => resolve("timeout"), this.#timeout + 5_000); });
    try {
      const out = await Promise.race([run, watchdog]);
      if (out !== "timeout") return out;
      run.catch(() => {});
      if (this.#mf === mf) await this.dispose();
      return { ok: false, error: "Execution timed out (sandbox restarted)" };
    } catch (e) {
      return { ok: false, error: `sandbox: ${e instanceof Error ? e.message : String(e)}` };
    } finally {
      clearTimeout(timer);
    }
  }

  execute(code: string) { return this.#op({ op: "execute", code }); }
  saveSnippet(name: string, executionId: string, description?: string) { return this.#op({ op: "save", name, executionId, description }); }
  deleteSnippet(name: string) { return this.#op({ op: "delete", name }); }

  async dispose(): Promise<void> {
    const mf = this.#mf;
    this.#mf = undefined;
    if (mf) await (await mf).dispose();
  }
}

const text = (t: string, isError = false) => (isError ? { content: [{ type: "text" as const, text: t }], isError: true } : { content: [{ type: "text" as const, text: t }] });

/** The Code Mode MCP server: `code`, `save_snippet`, `delete_snippet`. */
export function createCodeModeServer({ registry, pkg, runtime }: { registry: ToolRegistry; pkg: Pick<PackageInfo, "name" | "version">; runtime: CodeModeRuntime }): McpServer {
  const server = new McpServer({ name: pkg.name, version: pkg.version });
  const names = registry.tools.map((t) => t.name).join(", ");
  server.registerTool("code", {
    description: `Run JavaScript that calls this server's diagram tools, to do several steps in one call (build a draft and render it, render many diagrams in a loop, validate then fix).

Write ONE async arrow function in plain JavaScript (no TypeScript syntax) that returns a short summary. Globals:
- vela.<tool>(args): ${names}. Each returns the tool's result (JSON parsed when it is JSON, else its text); a tool error throws.
- codemode.search(query) → { results: [{ path, description }] }: find tools and saved snippets.
- codemode.describe("vela.<tool>") → { types }: a tool's input as TypeScript. Look it up before the first call of a tool.
- codemode.run(name, input?): run a saved snippet.
Await tool calls one at a time. No network, no filesystem. The result carries an executionId: pass it to save_snippet to keep a script that worked.

Example: async () => { const d = await codemode.describe("vela.list_shapes"); return await vela.list_shapes({ provider: "aws" }); }`,
    inputSchema: { code: z.string().describe("JavaScript async arrow function to execute") },
  }, async ({ code }) => {
    const r = await runtime.execute(code);
    if (!r.ok) return text(`Error: ${r.error}`, true);
    const out = r.value as { status: string; executionId?: string; result?: unknown; logs?: string[]; error?: string };
    if (out.status === "error") return text(`Error: ${out.error}${out.logs?.length ? `\nlogs:\n${out.logs.join("\n")}` : ""}`, true);
    return text(JSON.stringify({ executionId: out.executionId, result: out.result, ...(out.logs?.length ? { logs: out.logs } : {}) }, null, 2));
  });
  server.registerTool("save_snippet", {
    description: "Save the script of a completed `code` run as a named snippet: it appears in codemode.search and runs with codemode.run(name, input?). Kept across server restarts.",
    inputSchema: { name: z.string().regex(/^[A-Za-z0-9_.-]+$/), executionId: z.string(), description: z.string().optional() },
  }, async ({ name, executionId, description }) => {
    const r = await runtime.saveSnippet(name, executionId, description);
    return r.ok ? text(`Saved snippet "${name}".`) : text(`Error: ${r.error}`, true);
  });
  server.registerTool("delete_snippet", {
    description: "Delete a saved snippet.",
    inputSchema: { name: z.string() },
  }, async ({ name }) => {
    const r = await runtime.deleteSnippet(name);
    return !r.ok ? text(`Error: ${r.error}`, true) : r.value ? text(`Deleted snippet "${name}".`) : text(`No snippet "${name}".`, true);
  });
  return server;
}
