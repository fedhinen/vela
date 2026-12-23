---
name: vela-diagram
description: Produce an editable draw.io (.drawio) diagram — a cloud architecture (AWS, Azure, Google Cloud, Kubernetes, multicloud; multi-account, serverless, HA, DR), a UML sequence, a workflow / data-flow / state machine, or a typed diagram (Gantt, ER, class, swimlane, Kanban, journey, timeline, tree, layers) — and PNG/SVG/PDF from it. Use when the user asks for an architecture diagram, a solution topology, a request/auth/provisioning flow, a plan, a data model, or a diagram for an email, wiki, slide or PDF.
---

# vela diagrams

Drive the `vela-diagram` MCP server. The server is a renderer: it draws what
you describe (icons, containers, routes, alignment). **You** decide what is in
the diagram and how it is grouped. Every tool writes an **editable `.drawio`**
file. Deep reference: this repo's `AGENTS.md` and `README.md`.

## 1. Pick the view

| The user is describing | Build |
|---|---|
| What the system **is** — services, VPCs, accounts, data paths | `auto_generate_diagram` |
| What it **does, in order** — an auth handshake, a provisioning flow, a saga | `auto_generate_diagram` with `sequence` (extra page), or `generate_sequence_diagram` |
| A process, data flow or state machine | `generate_workflow_diagram` / `generate_dataflow_diagram` / `generate_lifecycle_diagram` |
| A plan, data model, class model, cross-team process, board, journey, hierarchy, stack | `generate_typed_diagram` (`gantt` / `er` / `class` / `swimlane` / `kanban` / `journey` / `timeline` / `tree` / `layers`) |

## 2. Build the model (outside the server)

The server reads no infrastructure files. Get the facts the cheapest way that
answers the question, then write `services` / `groups` / `connections`:

- The user's description — often enough; ask only what changes the drawing.
- Terraform: `terraform show -json | jq '.values.root_module'` (or the state),
  `terraform graph` for edges. Keep what the reader needs; count the rest
  (e.g. one "IAM roles ×14" service, not 14 icons).
- AWS CLI / docs / an existing diagram — same rule.

Big account (dozens of resources, few relations) → `layout: 'grid'`, one
`variant: 'group'` container per service type.

## 3. Group it

Read `patterns.md` (next to this file) for the group tree of each pattern:
multi-account, serverless, HA multi-AZ, DR, multicloud, hybrid, Kubernetes.
Rules that hold for all:

1. **Canonical service names** (`"Amazon S3"`, `"Azure Functions"`,
   `"Cloud Run"`); friendly name in `label`. `provider` for non-AWS.
2. **Containers mean a boundary** (account, region, VPC, AZ, subnet, cluster,
   cloud). Logical grouping only with `variant: 'group'`, and sparingly.
3. **Same structure, same wording**: AZ a and AZ b hold the same kinds of
   services in the same order — the layout then draws them as mirrors.
4. **Input order is drawing order**: list groups and services left→right
   (top→bottom with `direction: 'TB'`) as the reader should meet them.
5. **Type connections** (`network` / `iam` / `event` / `data`), labels short
   (a port, a verb). Third parties and on-prem actors: `external: true`.

## 4. Render and hand it over — human in the loop

1. `validate_diagram` with the same body; fix what it reports (cheap, text).
2. `auto_generate_diagram` (or the chosen tool).
3. **Stop.** Give the user the `.drawio` path and a two-line summary of what
   is grouped where. They open it in draw.io and tell you what to change.
4. Apply their feedback by changing the model (groups, order, direction,
   labels) and render again. Never patch the `.drawio` XML by hand.

**Do not export or look at a PNG on your own initiative** — images cost many
tokens. Only when the user explicitly asks you to review the image (e.g.
"revisa la imagen", "check how it looks"): `export_diagram` to PNG, read it
once, and check:

- icons of one row/column on one axis; no icon or name overlapped;
- sibling containers (subnets, AZs, accounts) with matching edges;
- arrows not crossing icons or names, few crossings, labels readable;
- grouping matches `patterns.md` and the user's words.

Report what you found, fix the model, render, and stop again. One image per
request, never a loop.

## Sequence page

Same schema as `generate_sequence_diagram`. `participants[]` (`actor: true`
for a human), `events[]` in order, each with a required `id` and `kind:
'message' | 'note'`. Fragments are a SEPARATE `fragments[]` array anchored by
event id (`{ kind: 'alt'|'opt'|'loop'|…, startId, endId }`). Every participant
should exist as a node or group in the architecture, worded the same way.

## Out of scope

No pricing, deploying, IaC, HTML, and no reading of infrastructure files.
