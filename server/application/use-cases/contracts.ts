// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The document contracts, generated from the sources they describe: diagram,
// sequence, flow-<type>, typed/<kind>, typed-diagram, and their shared parts
// (diagram/*, sequence/*, flow/*, common/*) — from the Zod schemas and the core's
// typed-diagram specs (JSON Schema 2020-12). The tool inputs and the OpenAPI
// document are added by the MCP adapter, from the same tool registry it serves.
import { z } from "zod";
import { exportTypeContracts } from "@aws-sample-live-diagram/core/typed";
import * as S from "#domain/schemas/architecture.ts";
import * as Q from "#domain/schemas/sequence.ts";
import * as F from "#domain/schemas/flow.ts";
import { SCHEMA_BASE } from "#domain/schemas/schema-ids.ts";

export { SCHEMA_BASE };

/** A JSON Schema document (or fragment). */
export type JsonSchema = Record<string, unknown>;

const posix = {
  dirname: (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "."),
  relative: (from: string, to: string) => {
    const f = from === "." ? [] : from.split("/");
    const t = to.split("/");
    let i = 0;
    while (i < f.length && i < t.length - 1 && f[i] === t[i]) i++;
    return [...f.slice(i).map(() => ".."), ...t.slice(i)].join("/");
  },
};

/** The $id of a contract. */
export const schemaUri = (id: string): string => `${SCHEMA_BASE}${id}.schema.json`;

function buildContracts(): Record<string, JsonSchema> {
  // One registry: a schema registered here becomes its own file, and every other
  // contract that uses it gets a $ref instead of a copy.
  const reg = z.registry<{ id: string; title?: string; description?: string }>();
  const add = (schema: z.ZodType, id: string, meta: { title?: string; description?: string } = {}) => { reg.add(schema, { id, ...meta }); return schema; };
  add(S.langText, "common/lang-text", { title: "Text or per-language map" });
  add(S.serviceSchema, "diagram/service");
  add(S.connectionSchema, "diagram/connection");
  add(S.groupSchema, "diagram/group");
  add(S.sequenceSchema, "diagram/sequence");
  add(Q.participantSchema, "sequence/participant");
  add(Q.eventSchema, "sequence/event");
  add(Q.fragmentSchema, "sequence/fragment");
  add(Q.groupSchema, "sequence/group");
  add(F.flowNodeSchema, "flow/node");
  add(F.flowEdgeSchema, "flow/edge");
  add(S.architectureSchema, "diagram", { title: "Architecture diagram", description: "An architecture as the staged builders assemble it (diagram_create → diagram_add_* → diagram_render) and validate_diagram checks it." });
  add(Q.sequenceInputSchema, "sequence", { title: "Sequence diagram", description: "Input of generate_sequence_diagram (minus outputPath)." });
  for (const t of ["workflow", "dataflow", "lifecycle"]) {
    add(F.flowInputSchema.extend({ type: z.literal(t) }), `flow-${t}`, { title: `${t} diagram`, description: `Input of generate_${t}_diagram (minus outputPath), with type '${t}'.` });
  }
  const { schemas } = z.toJSONSchema(reg, { uri: schemaUri, target: "draft-2020-12", io: "input", unrepresentable: "any" });

  const files: Record<string, JsonSchema> = {};
  for (const [id, s] of Object.entries(schemas)) files[id] = s as JsonSchema;

  // Typed diagrams: the core's specs as they are (x-* annotations kept), with
  // the envelope every typed document has (kind, title, subtitle).
  const contracts = exportTypeContracts();
  for (const [kind, c] of Object.entries(contracts)) {
    const schema = c.schema as JsonSchema & { required?: string[]; properties?: Record<string, unknown> };
    files[`typed/${kind}`] = {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: schemaUri(`typed/${kind}`),
      title: c.label, description: c.description, "x-category": c.category,
      ...(c.unique.length ? { "x-unique": c.unique } : {}),
      ...(c.refs.length ? { "x-refs": c.refs } : {}),
      ...schema,
      required: ["kind", ...(schema.required || [])],
      properties: { kind: { const: kind }, title: { type: "string" }, subtitle: { type: "string" }, ...schema.properties },
    };
  }
  files["typed-diagram"] = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: schemaUri("typed-diagram"),
    title: "Typed diagram",
    description: "Input `diagram` of generate_typed_diagram: one of the typed diagram specs, selected by `kind`.",
    type: "object", required: ["kind"],
    properties: { kind: { enum: Object.keys(contracts) } },
    oneOf: Object.keys(contracts).map(k => ({ $ref: schemaUri(`typed/${k}`) })),
  };

  return relativize(files);
}

// $refs to sibling contracts become relative paths (resolved against $id).
function relativize(files: Record<string, JsonSchema>): Record<string, JsonSchema> {
  const out: Record<string, JsonSchema> = {};
  for (const [id, s] of Object.entries(files)) {
    const from = posix.dirname(`${id}.schema.json`);
    out[id] = JSON.parse(JSON.stringify(s), (k, v: unknown) => {
      if (k === "$ref" && typeof v === "string" && v.startsWith(SCHEMA_BASE)) {
        const rel = posix.relative(from, v.slice(SCHEMA_BASE.length));
        return rel.startsWith(".") ? rel : `./${rel}`;
      }
      return v;
    }) as JsonSchema;
  }
  return out;
}

let memo: Record<string, JsonSchema> | undefined;
/** Document contracts: { id: JSON Schema } (memoized; ids like "diagram", "typed/er"). */
export function documentContracts(): Record<string, JsonSchema> {
  return (memo ||= buildContracts());
}
