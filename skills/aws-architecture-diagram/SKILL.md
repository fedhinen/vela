---
name: aws-architecture-diagram
description: Produce an editable draw.io (.drawio) AWS architecture diagram, UML sequence diagram, workflow / data-flow / state machine, or a typed diagram (Gantt, ER, class, swimlane, Kanban, journey, timeline, tree, layers) — and PNG/SVG/PDF from it. Use when the user asks for an architecture diagram, a solution topology, a visual of an AWS design, a request/auth/provisioning flow, or a diagram for an email, wiki, blog, slide, or PDF.
---

# AWS architecture diagrams

Drive the `aws-architecture-diagram` MCP server. Every tool writes an
**editable `.drawio`** file (one page per view). Deep reference lives in this
repo's `AGENTS.md` (authoring rules) and `README.md` (setup, every tool, full
examples); read them when a detail here is not enough.

## Pick the view before the tool

| The user is describing | Build |
|---|---|
| What the system **is** — services, VPCs, accounts, data paths | `auto_generate_diagram` |
| What the system **does, in order** — an auth handshake, a provisioning flow, a saga | A draft with `diagram_add_sequence` (second page), or `generate_sequence_diagram` alone |
| A process, data flow or state machine | `generate_workflow_diagram` / `generate_dataflow_diagram` / `generate_lifecycle_diagram` |
| A plan, data model, class model, process across teams, board, journey | `generate_typed_diagram` with `kind` `gantt` / `er` / `class` / `swimlane` / `kanban` / `journey` / `timeline` / `tree` / `layers` |

## The call

**One shot** — `auto_generate_diagram({ title, outputPath, services,
connections, groups? })`. Default to this.

**Incremental** — `diagram_create` → `diagram_add_services` /
`diagram_add_connections` / `diagram_add_groups` / `diagram_add_sequence` (any
order) → `diagram_render`. Use it when you are reasoning the architecture out
as you go, or when one payload would be unwieldy. `shape` may be omitted there.

Then: `validate_diagram` before you hand the file over — it catches unresolved
icons, dangling connection endpoints, and orphaned `parentId` references.

## Authoring rules that decide whether it looks right

1. **Canonical service names** — `"Amazon Simple Storage Service"` or
   `"Amazon S3"`, spelled as the AWS docs spell it. The icon resolves from the
   name; never guess an `icon` filename. Unsure → `validate_diagram`.
2. **`category`** per service (compute/storage/database/networking/security/
   integration/analytics/ai/management/general) — it drives the node colour.
3. **`role`** on every service, one line on what it does there. This is what
   makes the file documentation instead of boxes.
4. **Type the connections** — `network` / `iam` / `event` / `data`, so auth,
   async, and data flow read differently.
5. **Place things**: single VPC → `subnet: "public" | "private"`. Anything else
   (multi-VPC, multi-account, AZs, on-prem) → declare `groups` with `parent` for
   nesting and point services at them via `parentId`. Third-party or on-prem
   actors → `external: true`.
6. **Keep process detail out of the canvas** — it belongs in
   `connections[].label` or `role`. An AWS diagram guideline, and the thing
   that keeps a dense diagram readable.

## Sequence page

Same schema as `generate_sequence_diagram`. `participants[]`
(give `service` and the lifeline icon resolves itself; `actor: true` for a
human), then `events[]` **in order, each with a required `id`** and an explicit
`kind: 'message' | 'note'`. Combined fragments are a SEPARATE `fragments[]`
array anchored by event id (`{ kind: 'alt'|'opt'|'loop'|…, startId, endId }`) —
never inline begin/else/end events. Narrate the beats that matter (`title`,
`desc`, `code`, `proof`).

Keep the two views consistent: every participant should exist as a node or
group in the architecture, worded the same way.

## Images

`export_diagram` turns any `.drawio` into PNG/SVG/PDF (needs the draw.io CLI).

## Handoffs — this server does not price or deploy

The `render` CLI writes a neutral elements `.json` next to the HTML. Cost: hand the
sidecar to a pricing MCP. Do not
ask this server for IaC or prices.

## Gotchas

- **Letters instead of icons** means the AWS Architecture Icons were never
  installed — they are not bundled (Terms of Use). Point the user to the icon
  setup in the README: copy the AWS icon package into the shared
  `~/.aws-architecture-icons/icons` (once per machine, survives reinstalls).
- Group variants: `aws-cloud`, `region`, `vpc`, `public-subnet`,
  `private-subnet`, `availability-zone`, `account`, `organization`,
  `auto-scaling-group`, `group`, `corporate-data-center`, `on-premises`.
