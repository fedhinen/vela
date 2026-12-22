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
      deps.ts, drafts.ts       AppDeps; the staged-builder drafts
      files.ts                 write through the Workspace, report WrittenFile[]
      architecture.ts          auto / manual architecture .drawio (multi-page), validate_diagram
      inventory.ts             import_inventory
      builders.ts              diagram_* / sequence_* / <flow>_* drafts on a SessionStore
      players.ts               sequence, flow and typed diagrams → .drawio
      export.ts                .drawio → PNG / SVG / PDF
      catalog.ts               list_shapes
      contracts.ts             the JSON Schema contracts, from the Zod schemas and the typed specs
  adapters/
    inbound/mcp/
      tool.ts                  ToolDef (name, description, Zod shape, handler → { text, isError?, written? })
      tools/*.ts               the 37 tools, by area
      registry.ts              every tool in registration order + its contracts
      contracts.ts             tool inputs as tools/list announces them, openapi.yaml, get_schema
      server.ts, stdio.ts      createMcpServer (tools + schema://<name> resources); the stdio transport
    outbound/                  LocalWorkspace, NodePackageInfo, StderrLogger, MemorySessionStore,
                               DrawioCliExporter, package-root
  main/
    compose.ts                 adapters → createApplication → tool registry
    mcp-server.ts              the entry: compose, then serve stdio (the only reader of process.env)
```

## Providers

A cloud provider lives in `src/domain/providers/<provider>/`. Today there is
only `aws/`. To add Azure, GCP, Kubernetes or OCI, create its folder with the
same pieces (service names → draw.io shapes, container variants, and an
inventory if its infrastructure files are to be imported). There is no common
`Provider` interface yet: extract it when the second provider lands, from what
the two actually share.

AWS is still assumed outside `providers/aws/` in a few places, which a second
provider has to open up:

* `architecture/drawio-xml.ts` writes `mxgraph.aws4` styles (service icons,
  users / external actors, group shapes).
* `schemas/architecture.ts` lists the AWS group `variant`s and describes
  `service` / `shape` as AWS names.
* `architecture/validate.ts` (`MISSING_SHAPE`) and `layout/membership.ts` (the
  implicit AWS Cloud → VPC → subnet tree) are AWS-shaped.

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
| `SessionStore<T>` | drafts of the staged builders (`d1`, `s1`, `f1`, …) | `MemorySessionStore` |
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
  esbuild into `dist/mcp-server.js`. Runtime npm dependencies stay external.
  `dist/` is not committed: `npm install` builds it (`prepare`), and so does
  `npm test` (`pretest`) — the contract and golden tests start the bundle.
* `npm run typecheck` type-checks `src/` in strict mode (vitest type-strips the tests).
* `node scripts/smoke-bundle.mjs` starts the bundle with runtime dependencies
  only, lists the tools and renders two diagrams (CI, on every supported Node).

## Public surface kept stable

* `bin`: `vela-diagram-mcp` → `dist/mcp-server.js` (stdio MCP server).
* The 37 MCP tools, their input schemas, their result text and the published
  contracts served by `get_schema` and `schema://`.
