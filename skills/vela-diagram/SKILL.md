---
name: vela-diagram
description: Produce an editable draw.io (.drawio) diagram — an AWS architecture, a UML sequence, a workflow / data-flow / state machine, or a typed diagram (Gantt, ER, class, swimlane, Kanban, journey, timeline, tree, layers) — and PNG/SVG/PDF from it. Use when the user asks for an architecture diagram, a solution topology, a request/auth/provisioning flow, a plan, a data model, or a diagram for an email, wiki, slide or PDF.
---

# vela diagrams

Drive the `vela-diagram` MCP server. Every tool writes an **editable
`.drawio`** file (one page per view). Deep reference lives in this repo's
`AGENTS.md` (authoring rules) and `README.md` (every tool, one example per
type); read them when a detail here is not enough.

## Pick the view before the tool

| The user is describing | Build |
|---|---|
| What the system **is** — services, VPCs, accounts, data paths | `auto_generate_diagram` |
| What the system **does, in order** — an auth handshake, a provisioning flow, a saga | A draft with `diagram_add_sequence` (extra page), or `generate_sequence_diagram` alone |
| A process, data flow or state machine | `generate_workflow_diagram` / `generate_dataflow_diagram` / `generate_lifecycle_diagram` |
| A plan, data model, class model, process across teams, board, journey, hierarchy, stack | `generate_typed_diagram` with `kind` `gantt` / `er` / `class` / `swimlane` / `kanban` / `journey` / `timeline` / `tree` / `layers` |

## The call

**One shot** — `auto_generate_diagram({ title, outputPath, services,
connections, groups? })`, with `shape` on every service. Default to this.

**Incremental** — `diagram_create` → `diagram_add_services` /
`diagram_add_connections` / `diagram_add_groups` / `diagram_add_sequence` (any
order) → `diagram_render`. Use it when you reason the architecture out as you
go, or when one payload would be unwieldy. `shape` may be omitted there.

Unsure of a field → `get_schema({ name })`. Unsure of a shape → `list_shapes`.

## Authoring rules that decide whether it looks right

1. **Canonical service names** — `"Amazon Simple Storage Service"` or
   `"Amazon S3"`, spelled as the AWS docs spell it; the friendly name goes in
   `label`. `validate_diagram` flags services with no AWS4 shape.
2. **`category`** per service (compute/storage/database/networking/security/
   integration/analytics/ai/management/general).
3. **Type the connections** — `network` / `iam` / `event` / `data`, so auth,
   async and data flow read differently.
4. **Place things**: single VPC → `subnet: "public" | "private"`. Anything else
   (multi-VPC, multi-account, AZs, on-prem) → declare `groups` with `parent` for
   nesting and point services at them via `parentId`. Third-party or on-prem
   actors → `external: true`.
5. **Keep process detail out of the canvas** — it belongs in short
   `connections[].label`s.

## Sequence page

Same schema as `generate_sequence_diagram`. `participants[]` (`actor: true`
for a human), then `events[]` **in order, each with a required `id`** and an
explicit `kind: 'message' | 'note'`. Combined fragments are a SEPARATE
`fragments[]` array anchored by event id (`{ kind: 'alt'|'opt'|'loop'|…,
startId, endId }`) — never inline begin/else/end events.

Keep the two views consistent: every participant should exist as a node or
group in the architecture, worded the same way.

## Images

`export_diagram` turns any `.drawio` into PNG/SVG/PDF (needs the draw.io CLI).

## Out of scope

This server does not price, deploy or write IaC, and writes no HTML.
