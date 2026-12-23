// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The Code Mode host, run INSIDE workerd (Miniflare), bundled by
// scripts/build.mjs to bin/codemode-worker.js. A Durable Object holds
// Cloudflare's durable runtime (execution log, snippets, in SQLite); each
// script runs in a fresh Dynamic Worker (no network, no fs). The server's
// tools are the `vela` connector; each call goes back to the Node server
// through the HOST service binding (./runtime.ts).
import { DurableObject } from "cloudflare:workers";
import { CodemodeConnector, createCodemodeRuntime, DynamicWorkerExecutor } from "@cloudflare/codemode";
import type { ConnectorTools } from "@cloudflare/codemode";
import type { HostAnswer, HostCall, OpRequest, ToolDescriptor } from "./protocol.ts";

export { CodemodeRuntime } from "@cloudflare/codemode";

interface Env {
  LOADER: ConstructorParameters<typeof DynamicWorkerExecutor>[0]["loader"];
  HOST: { fetch(url: string, init: { method: string; body: string }): Promise<Response> };
  CODEMODE: DurableObjectNamespace<VelaCodemode>;
}

class VelaConnector extends CodemodeConnector {
  readonly #descriptors: ToolDescriptor[];
  readonly #host: Env["HOST"];
  constructor(ctx: DurableObjectState, env: Env, descriptors: ToolDescriptor[]) {
    super(ctx, env);
    this.#descriptors = descriptors;
    this.#host = env.HOST;
  }
  override name(): string { return "vela"; }
  protected override instructions(): string { return "Diagram tools of the vela MCP server: each writes or checks a .drawio diagram."; }
  protected override tools(): ConnectorTools {
    return Object.fromEntries(this.#descriptors.map(({ name, description, inputSchema }) => [name, {
      description,
      inputSchema,
      execute: async (args: unknown) => {
        const r = await this.#host.fetch("http://host/", { method: "POST", body: JSON.stringify({ name, args } satisfies HostCall) });
        const out = (await r.json()) as HostAnswer;
        if ("error" in out) throw new Error(out.error);
        return out.result;
      },
    }]));
  }
}

export class VelaCodemode extends DurableObject<Env> {
  override async fetch(req: Request): Promise<Response> {
    const body = (await req.json()) as OpRequest;
    const runtime = createCodemodeRuntime({
      ctx: this.ctx,
      executor: new DynamicWorkerExecutor({ loader: this.env.LOADER, timeout: body.timeout, limits: { cpuMs: body.timeout } }),
      connectors: [new VelaConnector(this.ctx, this.env, body.tools)],
    });
    switch (body.op) {
      case "execute": return Response.json(await runtime.execute({ code: body.code }));
      case "save": return Response.json(await runtime.saveSnippet(body.name, { executionId: body.executionId, description: body.description }));
      case "delete": return Response.json(await runtime.deleteSnippet(body.name));
    }
  }
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return env.CODEMODE.get(env.CODEMODE.idFromName("default")).fetch(req);
  },
};
