# Architecture

The MCP server is TypeScript (strict) in a **hexagonal (ports & adapters)**
layout. Every tool ends in a `.drawio` file (or, through `export_diagram`, an
image of one). Nothing renders HTML.

```
server/
  core/                        the diagram engine — pure; see server/core/README.md
    domain/                    group variants, membership, geometry, compound/flow/sequence layouts,
                               AWS service catalog, document schemas, the nine typed specs
    ports/                     LayoutEngine, LayeredLayoutEngine (types only)
    application/layout.ts      createCompoundLayout: ELK with a dagre fallback, over the ports
    adapters/layout/           elk.ts, dagre.ts — the only importers of elkjs / dagre
    index.ts, layout-engine.ts, typed/index.ts   the entries the rest of server/ uses
  domain/                      pure, deterministic, no I/O
    schemas/                   Zod contracts: architecture (services, connections, groups),
                               sequence, flow; schema ids
    architecture/              compound layout → draw.io XML; validateDiagram (rule codes + auto-repair)
    sequence/, flow/           UML sequence and workflow / data-flow / lifecycle → draw.io XML
    typed/                     one generator per typed kind (tree, layers, gantt, timeline, kanban,
                               journey, swimlane, er, class) + shared styles
    catalog/shapes.ts          AWS4 shape names; shapeForService(name)
    shared/                    draw.io file model, XML escaping, path helpers
  application/                 use cases — orchestrate the domain through ports; no Node APIs
    ports/index.ts             driven ports (below)
    index.ts                   createApplication(deps) → every use case
    use-cases/
      deps.ts, drafts.ts       AppDeps; the staged-builder drafts
      files.ts                 write through the Workspace, report WrittenFile[]
      architecture.ts          auto / manual architecture .drawio (multi-page), validate_diagram
      builders.ts              diagram_* / sequence_* / <flow>_* drafts on a SessionStore
      players.ts               sequence, flow and typed diagrams → .drawio
      export.ts                .drawio → PNG / SVG / PDF
      catalog.ts               list_shapes
      contracts.ts             the JSON Schema contracts, from the Zod schemas and the typed specs
  adapters/
    inbound/mcp/
      tool.ts                  ToolDef (name, description, Zod shape, handler → { text, isError?, written? })
      tools/*.ts               the 36 tools, by area
      registry.ts              every tool in registration order + its contracts
      contracts.ts             tool inputs as tools/list announces them, openapi.yaml, get_schema
      server.ts, stdio.ts      createMcpServer (tools + schema://<name> resources); the stdio transport
    outbound/                  LocalWorkspace, NodePackageInfo, StderrLogger, MemorySessionStore,
                               DrawioCliExporter, package-root
  main/
    compose.ts                 adapters → createApplication → tool registry
    mcp-server.ts              the entry: compose, then serve stdio (the only reader of process.env)
```

## Dependency rule and import convention

Dependencies point inwards only. `test/architecture.test.ts` enforces it for
`server/`, and `test/core-architecture.test.ts` for the layers inside
`server/core`.

| Layer | May import |
|---|---|
| `core` | `core`, plus `elkjs` / `dagre` in `core/adapters/layout` |
| `domain` | `domain`, `core`, `zod` |
| `application` | `application`, `domain`, `core`, `zod` |
| `adapters` | `adapters`, `application`, `domain`, `core`, npm packages, `node:*` |
| `main` | everything |

* Imports carry their real `.ts` extension. Across directories they use the
  package.json `"imports"` aliases (`#core/*`, `#domain/*`, `#application/*`,
  `#adapters/*`, `#main/*`); `./x.ts` only within the same directory; never `../`.
* Outside `server/core`, the core is reached only through its entries:
  `#core/index.ts`, `#core/layout-engine.ts`, `#core/typed/index.ts`.
* No `node:*`, `process.*` or platform names in `core`, `domain` or `application`.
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

## Build

* `npm run build:server` bundles `server/main/mcp-server.ts` with esbuild into
  `dist/server/` (committed, so a git install and `node mcp-server.js` work
  without a build step). Runtime npm dependencies stay external; the core and
  its JSON data are bundled in. `-- --check` fails when the committed bundle is
  stale (CI). `scripts/server-esbuild.mjs` holds the shared esbuild options.
* `npm run build:schema` writes `schema/` from the tool registry; `--check` in CI.
* `npm run typecheck` type-checks `server/` in strict mode (vitest type-strips the tests).

## Public surface kept stable

* `bin`: `vela-diagram-mcp` (stdio MCP server). The root `mcp-server.js` is a
  two-line shim to `dist/server/mcp-server.js`.
* The 36 MCP tools, their input schemas, their result text and the published
  contracts in `schema/`.
