# Architecture

The MCP server is TypeScript (strict) in a **hexagonal (ports & adapters)**
layout. Every tool ends in a `.drawio` file (or, through `export_diagram`, an
image of one). Nothing renders HTML.

```
src/
  domain/                      pure, deterministic, no I/O
    shared/                    draw.io file model, XML escaping, own-property lookups, text measuring,
                               the diagram palette, the JSON Schema subset types
    schemas/                   Zod contracts: architecture (services, connections, groups),
                               sequence, flow; schema ids
    layout/                    geometry, membership (groups → containers), the compound / flow /
                               sequence layouts; ports.ts (LayoutEngine, LayeredLayoutEngine),
                               engine.ts (createCompoundLayout over the port)
      engines/                 elk.ts, dagre.ts — the only importers of elkjs / dagre;
                               index.ts wires the production compound layout (ELK)
    architecture/              compound / grid layout → draw.io XML; validateDiagram (rule codes + auto-repair)
    sequence/, flow/           UML sequence and workflow / data-flow / lifecycle → draw.io XML
    typed/                     the nine typed kinds: <kind>.ts (spec) + drawio-<kind>.ts (generator),
                               index.ts (registry), validate.ts, style.ts, drawio-typed.ts
    providers/
      aws/                     everything AWS-specific:
        services.ts, service-icons.ts   service display name → icon → AWS4 shape
        shapes.ts                       DRAWIO_SHAPES (list_shapes), shapeForService
        groups.ts                       container variants (VPC, subnet, account…) → mxgraph.aws4 groups
        inventory/                      import_inventory: parsers (Terraform HCL / JSON / state,
                                        CloudFormation, AWS Config, AWS CLI), resource kinds, relations
  application/                 use cases — orchestrate the domain through ports; no Node APIs
    ports/index.ts             driven ports (below)
    index.ts                   createApplication(deps) → every use case
    use-cases/
      deps.ts                  AppDeps
      files.ts                 write through the Workspace, report WrittenFile[]
      architecture.ts          auto / manual architecture .drawio (multi-page), validate_diagram
      inventory.ts             import_inventory
      players.ts               sequence, flow and typed diagrams → .drawio
      export.ts                .drawio → PNG / SVG / PDF
      catalog.ts               list_shapes
      contracts.ts             the JSON Schema contracts, from the Zod schemas and the typed specs
  adapters/
    inbound/mcp/
      tool.ts                  ToolDef (name, description, Zod shape, handler → { text, isError?, written? })
      tools/*.ts               the 12 tools, by area
      registry.ts              every tool in registration order + its contracts
      contracts.ts             tool inputs as tools/list announces them, openapi.yaml, get_schema
      server.ts, stdio.ts      createMcpServer (tools + schema://<name> resources); the stdio transport
    outbound/                  LocalWorkspace, NodePackageInfo, StderrLogger,
                               DrawioCliExporter, package-root
  main/
    compose.ts                 adapters → createApplication → tool registry
    mcp-server.ts              the entry: compose, then serve stdio (the only reader of process.env)
```

## Providers

A service is drawn from the icon set of its `provider`: `aws` (default),
`azure`, `gcp` or `k8s`. Each lives in `src/domain/providers/<provider>/` and
exports one record (`providers/index.ts` → `Provider`):

* `resolve(name)` — a service name → shape key (`Azure Functions` →
  `function_apps`, `Cloud Run` → `cloud_run`, `Deployment` → `deploy`);
  aliases cover marketing names that differ from the icon name.
* `drawable(key)` — whether draw.io has that icon. `iconKey()` combines the two
  and is what `auto_generate_diagram` and `validate_diagram` use: an
  undrawable service is refused / reported, never drawn as an empty box.
* `iconStyle(key, category)` — the draw.io style: AWS4 `resourceIcon` on the
  category colour, Azure `img/lib/azure2/…svg` images, `mxgraph.gcp2.<key>`,
  `mxgraph.kubernetes.icon2;prIcon=<key>`.
* `shapes()` — what `list_shapes({ provider })` returns.

The icon names come from draw.io itself: `stencils.generated.ts` in each
folder is written by `node scripts/build-catalogs.mjs [app.asar]`, which reads
an installed draw.io desktop (it decodes `stencils.min.js` and lists the
`azure2` images). Re-run it after a draw.io upgrade and commit the result.
AWS keeps its curated name tables (`service-icons.ts`, `shapes.ts`) and maps
the shapes draw.io knows under an older name in `aws/stencils.ts`.

Containers: the AWS4 group styles (`aws/groups.ts`), plus `azure-*`, `gcp-*`
and `k8s-*` variants drawn as rectangles in the vendor's colour
(`providerGroupStyle`). Still AWS-only: the implicit AWS Cloud → VPC → subnet
tree from `subnet` (`layout/membership.ts`), users / external actors, and
`import_inventory`. OCI has no icon set in draw.io yet.

## Layout quality

`test/support/layout-score.ts` reads a written `.drawio` and measures it:
hard rules (overlapping icons or names, edges through icons, children outside
their container, diagonal segments) and soft metrics (crossings, bends, edges
through names, total edge length, area, aspect). `test/layout-quality.test.ts`
renders every scenario of `test/fixtures/scenarios/` and fails when a metric
gets worse than `baseline.json`. After a layout change:

```bash
node scripts/score-layouts.ts /tmp/out --png   # table + .drawio + PNG (draw.io CLI) to look at
node scripts/score-layouts.ts --baseline        # accept the new scores
```

The architecture and the flows share one ELK compound layout
(`layout/compound.ts`): icon names and edge labels are ELK labels (it keeps
room for them), edge ends are pinned to ELK's route so draw.io draws that route
as is, and cycles break against the author's order.

## Dependency rule and import convention

Dependencies point inwards only; `test/architecture.test.ts` enforces it.

| Layer | May import |
|---|---|
| `domain` | `domain`, `zod`, `yaml`; `elkjs` / `dagre` only in `domain/layout/engines` |
| `application` | `application`, `domain`, `zod`, `yaml` |
| `adapters` | `adapters`, `application`, `domain`, npm packages, `node:*` |
| `main` | everything |

* Imports carry their real `.ts` extension. Across directories they use the
  package.json `"imports"` aliases (`#domain/*`, `#application/*`,
  `#adapters/*`, `#main/*`); `./x.ts` only within the same directory; never `../`.
* No `node:*`, `process.*` or platform names in `domain` or `application`.
* Factory style: a module that needs the outside world exports `createX(deps)`
  returning plain functions bound to those deps; pure modules export plain functions.
* Use cases return **data** (results + the `WrittenFile[]` they wrote), never MCP
  payloads. Formatting into MCP `content` happens in `adapters/inbound/mcp`; the
  tool result text is pinned by `test/golden.test.ts`.

## Ports of the application

| Port | What it does | Adapter |
|---|---|---|
| `Workspace` | every file read or written on the caller's behalf | `LocalWorkspace` |
| `PackageInfo` | name, version, install root | `NodePackageInfo` |
| `Logger` | diagnostics (stderr; never stdout) | `StderrLogger` |
| `DrawioExporter` | .drawio → PNG / SVG / PDF | `DrawioCliExporter` (draw.io desktop; `xvfb-run` on headless Linux) |

## Typed diagrams

Nine kinds: tree, layers, gantt, timeline, kanban, swimlane, journey, er,
class. Each kind is two files in `src/domain/typed/`:

| File | What |
|---|---|
| `<kind>.ts` | **Spec**: `TypedDiagramSpec<KindDoc>` (`validate.ts`) — `kind`, `label` / `description` (pt-BR), `category`, the JSON Schema of the body (without `kind` / `title` / `subtitle`), `unique` id paths, `refs` (`{ from: 'relations[].from', to: 'entities[].id' }`) and `empty()`, a realistic example document the tests render and validate. |
| `drawio-<kind>.ts` | **Generator**: the document as draw.io cells. Deterministic layout (`textW` / `wrapText`, no DOM); colours from `style.ts`. A kind that needs a graph layout takes `dagreLayeredEngine` from `#domain/layout/engines/index.ts`. |

Register the spec in `typed/index.ts` and the generator in `typed/drawio-typed.ts`.
The schema keeps to the subset `validate.ts` checks: `type`, `properties`,
`required`, `additionalProperties: false`, `items`, `enum`, `anyOf`,
`minItems`, `maxItems`.

## Build

* `npm run build` (`scripts/build.mjs`) bundles `src/main/mcp-server.ts` with
  esbuild into `bin/vela-mcp.js`. Runtime npm dependencies stay external.
  `bin/` is not committed: `npm install` builds it (`prepare`), and so does
  `npm test` (`pretest`) — the contract and golden tests start the bundle.
* `npm run typecheck` type-checks `src/` in strict mode (vitest type-strips the tests).
* `node scripts/smoke-bundle.mjs` starts the bundle with runtime dependencies
  only, lists the tools and renders two diagrams (CI, on every supported Node).

## Public surface kept stable

* `bin`: `vela-diagram-mcp` → `bin/vela-mcp.js` (stdio MCP server).
* The 12 MCP tools, their input schemas, their result text and the published
  contracts served by `get_schema` and `schema://`.
