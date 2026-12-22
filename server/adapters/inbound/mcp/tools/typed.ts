// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// TYPED diagrams — one tool for every typed kind, written as .drawio. The input
// is checked by the kind's own spec (the core's typed registry), so the Zod shape
// only names the envelope; get_schema({ name: 'typed/<kind>' }) has the fields.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { DRAWIO_TYPED_KINDS } from "#domain/typed/drawio-typed.ts";
import { failure, text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

export function typedTools(app: Application): ToolDef[] {
  const kinds = DRAWIO_TYPED_KINDS as [string, ...string[]];
  return [
    tool("generate_typed_diagram",
      `Generate an editable draw.io (.drawio) typed diagram in ONE call: ${kinds.join(", ")}. Pass the document as \`diagram\` = { kind, title?, subtitle?, …fields of that kind }. The fields of each kind are its JSON Schema: get_schema({ name: 'typed/<kind>' }). An invalid document writes nothing and returns the spec's messages.`,
      {
        outputPath: z.string().describe("Output .drawio file path"),
        diagram: z.looseObject({
          kind: z.enum(kinds).describe("Diagram kind."),
          title: z.string().optional(),
          subtitle: z.string().optional(),
        }).describe("The typed document: { kind, title?, subtitle?, … } with the fields of get_schema({ name: 'typed/<kind>' })."),
      },
      ({ outputPath, diagram }) => {
        const r = app.players.writeTyped(outputPath, diagram);
        if ("errors" in r) return failure(`Invalid ${diagram.kind} diagram:\n${r.errors.map(e => `  • ${e}`).join("\n")}`);
        return text(`${diagram.kind} diagram saved: ${outputPath}\nOpen it in draw.io.`, r.written);
      }),
  ];
}
