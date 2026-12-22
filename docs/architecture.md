# Architecture

The MCP server is TypeScript (strict) and follows a **hexagonal (ports & adapters)**
layout. The diagram vocabulary and renderers shared with downstream apps live in
the separate workspace package `packages/diagram-core` (`@aws-sample-live-diagram/core`,
also TypeScript), which the server consumes only through its public entries.

```
server/
  domain/                      the hexagon's core — pure, deterministic, no I/O
    ports/index.ts             what the domain needs from outside: TemplateSource, IconSource, Diagnostics,
                               LocalFileReader, LayoutStore, ComponentSource, BundleCache, Hasher
    index.ts                   createDomain(ports) → icons, html, flow, sequence, validator, layouts, spec
    schemas/                   Zod contracts of every document (architecture spec, sequence, flow, layout, app) + inferred types
    architecture/              compound layout (ELK), draw.io XML, validation + auto-repair, contrast
    render/                    HTML renderers (architecture page, flow, sequence), icon resolver, spec → HTML
    layouts/                   component catalog, presets, layout resolution, theme CSS, warnings
    catalog/                   draw.io shape names
    shared/                    base64, JSON embedding, path helpers, the self-contained (no remote load) check
  application/                 use cases — orchestrate the domain through ports; no Node APIs
    ports/index.ts             driven ports (below)
    index.ts                   createApplication(deps) → every use case
    use-cases/
      deps.ts, drafts.ts       AppDeps (domain + ports + sessions + DIAGRAM_SCHEMA_URL); the staged-builder drafts
      files.ts                 WrittenFiles (write through the Workspace, report WrittenFile[]), readJsonFile
      render-spec.ts           spec → HTML + <name>.spec.json + elements JSON; the `render` CLI; bundles on demand
      architecture.ts          the .drawio paths (auto/manual, multi-page), validate_diagram
      builders.ts              diagram_* / sequence_* / <flow>_* drafts on a SessionStore
      players.ts               sequence, flow and typed diagrams → .drawio
      export.ts                .drawio → PNG/SVG/PDF
      catalog.ts               list_shapes
      contracts.ts             the document contracts (JSON Schema 2020-12) from the Zod schemas and the core's typed specs
  adapters/
    inbound/mcp/
      tool.ts                  ToolDef (name, description, Zod shape, handler → { text, isError?, written? })
      tools/*.ts               the 41 tools, by area (architecture, export, catalog, builders, sequence, flow)
      registry.ts              every tool in registration order + its Contracts
      contracts.ts             tool inputs (as tools/list announces them), openapi.yaml, get_schema
      server.ts                createMcpServer: registerTool / registerResource (schema://<name>)
      stdio.ts                 the stdio transport
    inbound/cli/cli.ts         render / validate
    outbound/                  Node implementations of the ports
      (domain)                 PackageTemplateSource, FsIconSource, StderrDiagnostics, NodeLocalFileReader,
                               FsLayoutStore, FsComponentSource, FsBundleCache, NodeHasher → nodeDomainPorts({ env })
      (application)            LocalWorkspace, NodePackageInfo, StderrLogger, MemorySessionStore, DrawioCliExporter,
                               ViteBundleBuilder
  main/                        composition roots — the only place that reads process.env / process.argv
    compose.ts                 adapters → createDomain → createApplication → tool registry
    mcp-server.ts              CLI when argv[2] is a command; else stdio MCP
    render.ts                  the library facade behind exports["./render"]
  assets/                      templates bundled into the build (HTML, generated inline scripts)
```

## Dependency rule and import convention

Dependencies point inwards only. `test/architecture.test.ts` enforces it.

| Layer | May import |
|---|---|
| `domain` | `domain`, `assets`, the core, `zod` |
| `application` | `application`, `domain`, `assets`, the core, `zod` |
| `adapters` | `adapters`, `application`, `domain`, `assets`, npm packages, `node:*` |
| `main` | everything |

* Imports carry their real `.ts` extension. Across directories they use the package.json `"imports"`
  aliases (`#domain/*`, `#application/*`, `#adapters/*`, `#main/*`, `#assets/*`); `./x.ts` only within the
  same directory; never `../`.
* The core only through its public entries: `@aws-sample-live-diagram/core`, `/typed`, `/layout-engine`,
  `/react`, `/typed-react` (the `"source"` export condition points them at the TypeScript sources for
  type-checking, tests and the bundle).
* No `node:*`, `process.*` or platform names (the browser, ffmpeg, the bundlers, the runtime) in `domain`
  or `application`.
* Factory style: a module that needs the outside world exports `createX(deps)` returning plain functions
  bound to those deps; pure modules export plain functions.
* Use cases return **data** (results + the `WrittenFile[]` they wrote), never MCP payloads. Formatting into
  MCP `content` happens in `adapters/inbound/mcp`; the text of every tool result is kept byte-identical to
  earlier releases (`test/golden.test.ts`).

## Ports of the application

| Port | What it does | Adapter |
|---|---|---|
| `Workspace` | every file read or written on the caller's behalf | `LocalWorkspace` |
| `PackageInfo` | name, version, install root | `NodePackageInfo` |
| `Logger` | diagnostics (stderr; never stdout) | `StderrLogger` |
| `SessionStore<T>` | drafts of the staged builders (`d1`, `s1`, `f1`, …) | `MemorySessionStore` |
| `DrawioExporter` | .drawio → PNG / SVG / PDF | `DrawioCliExporter` (draw.io desktop; `xvfb-run` on headless Linux) |
| `BundleBuilder` | the page with a layout's custom components | `ViteBundleBuilder` (a clone with dev dependencies) |

## Composition

`server/main/compose.ts` wires one composition per process, used by the stdio server and the CLI:
`LocalWorkspace` (any path; relative to the working directory) and the domain's `NodeLocalFileReader`.

## The core package (`packages/diagram-core`)

The core follows the same style, one level down:

| Layer | What | May import |
|---|---|---|
| `src/domain` | vocabulary, schemas, typed specs, diagram model, membership, layout primitives, the compound-layout plan/read, flow + sequence layouts, themes, inline grammar, icons, costs, a11y, i18n | `domain` |
| `src/ports` | `LayoutEngine`, `LayeredLayoutEngine`, `UrlState`, `Clipboard`, `FileSaver`, `Environment` (types only) | `domain` types |
| `src/application` | `createCompoundLayout`, the walkthrough step machine, the `#env` / `#page` deep links, export payloads, editor ops, the component registry | `application`, `domain`, `ports` types |
| `src/adapters/layout` | `elk.ts`, `dagre.ts` (the only importers of elkjs / dagre) | inward + elkjs, dagre |
| `src/adapters/browser` | the presentation ports over window / document / navigator | `domain`, `ports` |
| `src/adapters/react` | components, typed views, `<CoreHostProvider ports>` (defaults: the browser adapters and the production engines) | inward + react, @xyflow/react, framer-motion, d3-shape |
| entries | `index.ts`, `layout-engine.ts` (the use case composed with the elk/dagre adapters), `react.tsx`, `typed/index.ts`, `typed/views/index.tsx` | everything |

Same import convention (`#core/<layer>/…` with real extensions, `./x.ts` within a
directory, never `../`), enforced by `test/core-architecture.test.ts`. The three
modules the HTML players inline as classic scripts (`domain/flowLayout.ts`,
`domain/sequenceLayout.ts`, `domain/codeBlocks.ts`) stay import-free.
`scripts/core-parity.mjs` renders a fixed document set through the MCP and diffs
HTML, DOM and screenshots (light/dark, per walkthrough beat) between two builds.

## Build

* `npm run build:server` bundles `server/main/mcp-server.ts` and `server/main/render.ts` with esbuild into
  `dist/server/` (committed, so `npx github:aws-samples/…`, a git install and `node mcp-server.js` work
  without a build step). Runtime npm dependencies stay external; the core, the JSON data and the HTML
  templates are bundled in. `-- --check` fails when the committed bundle is stale (CI).
  `scripts/server-esbuild.mjs` holds the shared esbuild options.
* `npm run build:inline` compiles the core's browser-side layout engines to the classic-script bodies the
  flow/sequence players inline (`server/assets/generated/inline-scripts.ts`; `--check` in CI).
* `npm run build:schema` writes `schema/` from the tool registry (bundled on the fly); `--check` in CI.
* `npm run typecheck` type-checks the core, the server and the standalone app in strict mode.

## Public surface kept stable

* `bin`: `sample-architecture-diagram-mcp-server` (stdio MCP server + CLI). The root `mcp-server.js` is a
  two-line shim to `dist/server/mcp-server.js`, so existing client configs keep working.
* `exports["./render"]` (and `"."`): `generateHtml`, `diagramParts`, `resolveTabs`, `toDataUri`,
  `iconForService`, `iconForShape`, `iconResolutionReport`, `inlineIconRefs`, `SERVICE_ICONS`,
  `SHAPE_ICONS`, plus `generateSequenceHtml` / `generateFlowHtml` (`dist/server/render.js`).
* The 41 MCP tools, their input schemas, their result text and the published contracts in `schema/`.
