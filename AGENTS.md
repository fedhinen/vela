# AGENTS.md

Guidance for AI agents driving this MCP server. The primary consumer is an
agent that turns a described system into a diagram.

Every tool that writes a diagram writes an editable **`.drawio`** file (one page
per view). Nothing else is produced: no HTML, no IaC, no prices.

## Pick the right tool

- **`auto_generate_diagram`** — the default for an architecture: one call,
  auto layout, native icons — AWS by default; Azure, Google Cloud and
  Kubernetes through each service's `provider` (mix them for multicloud). `shape` may be omitted (deduced from the
  service name; a name that resolves to nothing is refused). `sequence` adds a
  UML sequence as a second page of the same file.
- **An existing account** — the server reads no infrastructure files. Build
  `services` / `groups` / `connections` yourself from whatever fits (`terraform
  show -json`, `terraform graph`, AWS CLI, docs, the user) and pass them to
  `auto_generate_diagram` (`layout: 'grid'` for many resources).
- **`generate_diagram`** — only when you need manual x/y control.
- **`generate_sequence_diagram`** — a UML sequence alone.
- **`generate_workflow_diagram` / `generate_dataflow_diagram` /
  `generate_lifecycle_diagram`** — flows.
- **`generate_typed_diagram`** — `diagram.kind` one of `tree`, `layers`,
  `gantt`, `timeline`, `kanban`, `journey`, `swimlane`, `er`, `class`; the other
  fields follow `get_schema({ name: "typed/<kind>" })`. An invalid body is
  refused with the spec's messages: fix it and call again.
- **`validate_diagram`** — lint services / connections / groups before
  rendering (stable rule codes, optional auto-repair).
- **`export_diagram`** — rasterize an existing `.drawio` to PNG/SVG/PDF (needs
  the draw.io CLI installed).
- **`list_shapes`** — the shape names of a provider (`provider: 'aws' |
  'azure' | 'gcp' | 'k8s'`), when a service does not resolve.
- **Schemas:** `get_schema({ name })` (or the `schema://<name>` resources)
  returns this server's own contract for any input — use it instead of
  guessing a field.

## Code mode (`VELA_CODE_MODE=1`)

Started with `VELA_CODE_MODE=1`, the server serves `code`, `save_snippet` and
`delete_snippet` instead of the list above (Cloudflare's `@cloudflare/codemode`
durable runtime). `code` takes a plain JavaScript async arrow function:

- `vela.<tool>(args)` calls a tool and returns its result (JSON parsed when it
  is JSON, else the text); an error or invalid arguments throw.
- `codemode.search(query)` finds tools and snippets; `codemode.describe(
  "vela.<tool>")` returns a tool's input as TypeScript — look it up before
  the first call of a tool.
- `codemode.run(name, input?)` runs a saved snippet.

```js
async () => {
  const out = [];
  for (const env of ["dev", "prod"]) {
    out.push(await vela.auto_generate_diagram({
      title: `API ${env}`, outputPath: `/tmp/api-${env}.drawio`,
      services: [{ id: "fn", service: "AWS Lambda", category: "compute" },
                 { id: "db", service: "Amazon DynamoDB", category: "database" }],
      connections: [{ id: "c", source: "fn", target: "db", type: "data" }],
    }));
  }
  return out;
}
```

- The answer is `{ executionId, result, logs? }`. `save_snippet({ name,
  executionId, description? })` keeps a script that worked; snippets live in
  `VELA_CODEMODE_DIR` (default `$XDG_DATA_HOME/vela/codemode`, i.e.
  `~/.local/share/vela/codemode`) across restarts.
- The script runs in workerd (Miniflare, a Dynamic Worker per call): no
  network, no filesystem, only `vela.*` and `codemode.*`. 60 s per script —
  a script that hangs (even `while(true){}`) restarts the sandbox. The first
  call starts workerd (~0.5 s).
- Await tool calls one at a time; return a short summary, not whole files.
  The `schema://` resources are not served in this mode (`vela.get_schema`).

## Authoring a good architecture call

1. **Name services canonically.** Use the official AWS name (e.g. `"Amazon
   Simple Storage Service"` or `"Amazon S3"`); the AWS4 shape is deduced from
   it when `shape` is omitted. Put a friendly name in `label`. `validate_diagram` reports
   services with no shape (`MISSING_SHAPE`); `list_shapes` lists valid ones.
2. **Set `category`** (compute/storage/database/networking/security/integration/
   analytics/ai/management/general).
3. **Type the connections** (`network`/`iam`/`event`/`data`) so relationships
   read correctly (auth vs. async vs. data flow), and keep labels short (a
   port, a verb).
4. **Place things:**
   - Single VPC → just set `subnet: "public" | "private"` per service.
   - Anything else (multi-VPC, multi-account, AZs, on-prem) → declare `groups`
     (with `parent` for nesting) and point each service at one via `parentId`.
   - Third-party / on-prem actors → `external: true`.
5. **Keep process detail in `connections[].label`**, not as extra floating
   text — the canvas stays clean (AWS diagram guideline).

## When the flow matters: add a sequence page

If the ask is about an **order of operations** (a provisioning flow, an auth
handshake, a CI/CD pipeline, a saga), the architecture alone under-serves it.
Pass `sequence` to `auto_generate_diagram` and it writes the SAME `.drawio`
with an extra page: the UML sequence. It is the same schema as the
standalone `generate_sequence_diagram`.

- `participants[]`: `{ id, label, sub?, actor?, stereotype? }` — `actor: true`
  for a human.
- `events[]` in order, each with a **required `id`** and an explicit `kind`:
  - `{ kind: 'message', id, from, to, label, arrow? }` — `arrow:
    'sync'|'async'|'reply'` (reply = dashed return), plus
    `activate`/`deactivate`/`create`/`destroy`/`found`/`lost`.
  - `{ kind: 'note', id, over: [a, b], label }` for a band of explanation.
- `fragments[]` is a SEPARATE array anchored by event id — never inline
  begin/else/end events: `{ kind: 'alt'|'opt'|'loop'|'par'|'break'|'critical'|'ref'|
  'neg'|'assert', label, startId, endId, dividers?: [{ beforeId, label }] }`.
- `groups[]` boxes participant columns: `{ label, participants: [ids] }`.
- Keep the two views CONSISTENT: every sequence participant should exist as a
  node (or group) in the architecture, using the same wording.

## Providers (multicloud)

Set `provider` on a service to draw it from that vendor's icons; AWS when
omitted. Use the vendor's own service name and let the shape be deduced:

- `azure`: `"Azure Functions"`, `"Azure Cosmos DB"`, `"Azure Service Bus"`,
  `"Azure Kubernetes Service"`, `"Azure Front Door"`, `"Azure Key Vault"`…
- `gcp`: `"Cloud Run"`, `"Cloud SQL"`, `"Pub/Sub"`, `"BigQuery"`,
  `"Google Kubernetes Engine"`, `"Cloud Load Balancing"`…
- `k8s`: `"Ingress"`, `"Service"`, `"Deployment"`, `"StatefulSet"`, `"Pod"`,
  `"ConfigMap"`, `"Secret"`, `"Persistent Volume Claim"`, `"HPA"`…

Azure icons are draw.io's `img/lib/azure2/*.svg` images: they render in
draw.io and through `export_diagram`, not necessarily in other viewers.

A name that resolves to no icon is refused with the services named: pass a
`shape` from `list_shapes({ provider })`. For a multicloud view, give each
cloud its own top-level container (`aws-cloud`, `azure-cloud`, `gcp-cloud`)
and connect across them; label cross-cloud edges with what travels.

## Group variants

AWS: `aws-cloud`, `region`, `vpc`, `public-subnet`, `private-subnet`,
`availability-zone`, `account`, `organization`, `auto-scaling-group`, `group`
(generic logical), `corporate-data-center`, `on-premises`.
Azure: `azure-cloud`, `azure-subscription`, `azure-resource-group`,
`azure-region`, `azure-vnet`, `azure-subnet`. Google Cloud: `gcp-cloud`,
`gcp-project`, `gcp-region`, `gcp-zone`, `gcp-vpc`. Kubernetes: `k8s-cluster`,
`k8s-namespace`, `k8s-node`.

## Gotchas

- Layout (`auto_generate_diagram`):
  - `layout: 'flow'` (default) — ELK by the connections, left→right
    (`direction: 'LR'`; `'TB'` for top→bottom, names then sit right of the
    icons), with ELK's orthogonal routes.
    Users (only when a connection uses `users`) and `external` actors sit in
    the graph, outside every container. After ELK, icons within 24 px of a
    shared axis are put on it (10 px grid), containers grow to hold their
    contents, and sibling containers side by side (stacked) share their top
    and bottom (left and right) edges.
  - `layout: 'grid'` — many resources, few connections (an account
    overview): each container packs its resources in a near-square grid
    and containers are packed in rows, so the canvas grows as a rectangle.
    Group resources by service with `variant: 'group'` containers.
    Eight or more same-type lines from one resource into one container are
    drawn as a single line to the container ("N × lambda"); a connection may
    name a group id as its end. Containers that talk to each other are packed
    next to each other.
  - Typed connections get a legend of the types in use, right of the canvas.
- Rendering: bare AWS icons (no cards), names on a white band, connections
  drawn under the icons, not numbered (`label` sits on the arrow).
  Containers are real draw.io parents: moving one moves what it holds.
- Flow diagrams (workflow/dataflow/lifecycle) take `direction: 'TB'`
  (default) or `'LR'`.
- Paths: `outputPath` is relative to the server's working directory unless
  absolute; parent directories are created.
- Drafts live in memory: they are lost when the server restarts.
