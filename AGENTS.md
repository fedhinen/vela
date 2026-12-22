# AGENTS.md

Guidance for AI agents driving this MCP server. The primary consumer is an
agent that turns a described architecture into a diagram.

## Pick the right tool

Every tool that writes a diagram writes an editable **`.drawio`** file (one page
per view). No tool writes HTML; the interactive page is the `render` CLI's job.

- **`auto_generate_diagram`** — the default for an architecture: one call,
  auto layout, native AWS4 shapes.
- **`diagram_create` → `diagram_add_*` → `diagram_render`** — the same diagram
  built in stages; `diagram_add_sequence` adds a UML sequence as a second page.
  `shape` may be omitted in a draft (deduced from the service name).
- **`generate_diagram`** — only when you need manual x/y control.
- **`generate_sequence_diagram`** (or `sequence_*` drafts) — a UML sequence alone.
- **`generate_workflow_diagram` / `generate_dataflow_diagram` /
  `generate_lifecycle_diagram`** (or `<type>_*` drafts) — flows.
- **`generate_typed_diagram`** — `diagram.kind` one of `tree`, `layers`,
  `gantt`, `timeline`, `kanban`, `journey`, `swimlane`, `er`, `class`; the other
  fields follow `get_schema({ name: "typed/<kind>" })`. An invalid body is
  refused with the spec's messages: fix it and call again.
- **`export_diagram`** — rasterize an existing `.drawio` to PNG/SVG/PDF (needs
  the draw.io CLI installed).
- **Pricing / cost:** this server does NOT price. Hand the diagram off — the
  elements `.json` the `render` CLI writes next to the HTML — to a cost app such as `aws-cost-app-mcp` (a
  separate MCP), which resolves calculator keys and prices via calculator.aws
  (no AWS credentials).

## Layouts, spec files and schemas

- **HTML page (CLI only):** `render <name>.spec.json [--layout <preset>]`
  builds the interactive page; `layout` (a preset such as `default`/`cost`, a
  saved name, or inline `{ extends, patch, slots, theme, branding }`) changes
  what it shows.
- **Schemas:** `get_schema({ name })` (or the `schema://<name>` resources)
  returns this server's own contract for any input — use it instead of
  guessing a field.

## Authoring a good architecture call

1. **Name services canonically.** Use the official AWS name (e.g. `"Amazon
   Simple Storage Service"` or `"Amazon S3"`). The icon is auto-resolved from
   the name — do NOT guess an `icon` filename. `validate_diagram` reports names
   that do not resolve.
2. **Set `category`** (compute/storage/database/networking/security/integration/
   analytics/ai/management/general) — it drives the node color.
3. **Add `role`** to every service — one line on what it does. This is what makes
   the diagram documentation, not just boxes.
4. **Type the connections** (`network`/`iam`/`event`/`data`) so relationships
   read correctly (auth vs. async vs. data flow).
5. **Place things:**
   - Single VPC → just set `subnet: "public" | "private"` per service.
   - Anything else (multi-VPC, multi-account, AZs, on-prem) → declare `groups`
     (with `parent` for nesting) and point each service at one via `parentId`.
   - Third-party / on-prem actors → `external: true`.
6. **Capture the WHY in `role` and connection labels** — the `.drawio` has no
   walkthrough or prose tabs.
7. **Do NOT ask this server to generate IaC.** The IaC button emits a spec for
   the official `awslabs.aws-iac-mcp-server`; hand off to that.
8. **(HTML page via the `render` CLI only) Add a `caption` when the file will be read without you.** The diagram's
   `title`/`subtitle` only live in the small floating dock, so a diagram opened
   cold — an email attachment, a wiki link, a PDF page — starts as boxes with no
   framing. `caption` renders a header band above the canvas:

   ```jsonc
   "caption": {
     "eyebrow": "Arquitetura alvo",              // small uppercase label, AWS orange
     "title": "Portal do Cidadão — camada pública",
     "text": "One paragraph: what this shows and for whom.",
     "meta": ["Versão: v2", "Data: 28/09/2026", "Ambiente: produção"]
   }
   ```

   A plain string (or a `{ en, pt }` map) is shorthand for just `text`. Each
   `meta` entry written as `"Label: value"` renders as a labelled stat; anything
   else renders as a bare value. In a **tabbed** document the band sits above the
   tab rail, so it frames every view. Omit `caption` for the classic bare canvas
   (a slide, or a diagram whose surrounding page already has the title).

## When the flow matters: add a sequence page

If the user's ask is about an **order of operations** (a vend/provisioning flow, an
auth handshake, a CI/CD pipeline, a saga), the architecture alone under-serves it.
Call `diagram_add_sequence` on a draft and `diagram_render` writes the SAME
`.drawio` with a second page: the UML sequence. It is the SAME schema as the
standalone `generate_sequence_diagram` — author it once, use it either way.
Narration fields (`desc`, `code`, `proof`, `tone`, `badge`) are accepted but not
drawn in the `.drawio`.

- `participants[]`: `{ id, label, sub?, service?, icon?, actor?, stereotype? }` — give
  `service` (canonical AWS name) and the icon resolves itself; use `icon:
  'tech-icons/<x>.svg'` for non-AWS lifelines; `actor: true` for a human.
- `events[]` in order, each with a **required `id`** and an explicit `kind`:
  - `{ kind: 'message', id, from, to, label, arrow?, tone?, badge?, … }` —
    `arrow: 'sync'|'async'|'reply'` (reply = dashed return), `badge: 'gate'` for a
    blocking check, plus `activate`/`deactivate`/`create`/`destroy`/`found`/`lost`.
  - `{ kind: 'note', id, over: [a, b], label }` for a band of explanation.
- `fragments[]` is a SEPARATE array anchored by event id — never inline
  begin/else/end events: `{ kind: 'alt'|'opt'|'loop'|'par'|'break'|'critical'|'ref'|
  'neg'|'assert', label, startId, endId, dividers?: [{ beforeId, label }] }`.
- `groups[]` boxes participant columns: `{ label, participants: [ids], tone? }`.
- Narrate the important beats: `title`, `flow`, `desc` (inline markdown), `code` +
  `codeLabel`, and `proof` (free text or `{repo, path, ref, lines}` → clickable link).
- Add `tabs[]` yourself only when you need more than the two default tabs (e.g. a
  `kind: 'doc'` tab with `sections[]` for runbook/decision prose). Tab labels
  default per kind, so `{ id, kind }` is enough.
- Keep the two views CONSISTENT: every sequence participant should exist as a node
  (or group) in the architecture, using the same wording.

## Typed diagrams

`generate_typed_diagram({ outputPath, diagram })` writes one typed diagram as
`.drawio` for the nine kinds above. The interactive page (`render` CLI) also
takes a `kind: 'typed'` tab: a `kind: 'typed'` tab carries one typed diagram: `{ id, kind: 'typed', label?,
diagram: { kind, title?, … } }` with `diagram.kind` one of `er`, `gantt`,
`swimlane`, `tree`, `timeline`, `kanban`, `journey`, `quadrant`, `venn`,
`layers`, `fishbone`, `wardley`, `flywheel`, `class`, `workflow`. Each kind's
fields follow its spec in `packages/diagram-core/src/domain/typed/<kind>.ts` (the same
specs a downstream app validates with); an invalid body fails the render with
the spec's messages, so fix it and render again.

- Use a typed diagram for what the architecture canvas is not: a migration plan
  (`gantt`), a data model (`er`), a cross-team process (`swimlane`), a decision
  tree (`workflow` — decisions, branches that converge, narrated `steps`).
- A `workflow` tab is the same document `generate_workflow_diagram` takes
  (nodes, edges, steps); node icons resolve from `service`.

## Group variants

`aws-cloud`, `region`, `vpc`, `public-subnet`, `private-subnet`,
`availability-zone`, `account`, `organization`, `auto-scaling-group`, `group`
(generic logical), `corporate-data-center`, `on-premises`.

## Gotchas

- Icons are not bundled. If a diagram comes out as letters, the icon set is
  missing: point the user to the icon setup in the README (copy the AWS icon
  package into the shared `~/.aws-architecture-icons/icons`, once per machine).
- Layouts: `LR` (default) or `TB` for the architecture canvas; flow diagrams
  default to `TB`.
- Keep process/step detail in `connections[].label` and walkthrough beats, not as extra
  floating text — the canvas stays clean (AWS diagram guideline).
