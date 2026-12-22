# Changelog

All notable changes to vela (formerly the AWS Architecture Diagram MCP server) are documented here.

## [Unreleased]

- **Breaking — tools:** the 25 draft tools are gone (`diagram_*`,
  `sequence_*`, `workflow_*`, `dataflow_*`, `lifecycle_*` create/add/render);
  12 tools remain. `auto_generate_diagram` takes their place: `shape` is now
  optional (deduced from the service name, refused when nothing matches) and
  `sequence` writes a UML sequence as a second page of the same `.drawio`.
- **Breaking — install:** `bin/` is no longer committed. `npm ci` / `npm
  install` builds `bin/vela-mcp.js` (`prepare`); `bin` and the plugin's
  `.mcp.json` point at it, and the root `mcp-server.js` shim is gone. Point MCP
  client configs at `bin/vela-mcp.js`.
- **Removed:** the generated `schema/` folder and `npm run build:schema`; the
  contracts are served by `get_schema` and the `schema://<name>` resources, as
  before.
- **Restructured:** the sources live in `src/` (was `server/`); the former
  shared core is folded into `src/domain/` (`layout/`, `typed/`, `shared/`),
  and everything AWS-specific sits in `src/domain/providers/aws/`, ready for
  other providers. Code only the HTML renderers used is deleted (radial layout,
  the dagre compound fallback, icon theming, walkthrough steps, the old
  document schemas).
- Removed the files inherited from the aws-samples template (code of conduct,
  security, support, contributing, issue / PR templates).

## [3.0.0] — 2026-12-22

A draw.io-only server, renamed **vela**. The 36 MCP tools are unchanged in name
and keep writing `.drawio`; everything that only served the HTML page is gone.

- **Breaking — renamed:** package and bin `vela-diagram-mcp` (was
  `sample-architecture-diagram-mcp-server`), MCP server key and plugin
  `vela-diagram` (was `aws-architecture-diagram`), skill `skills/vela-diagram/`.
  Update the key and path in your MCP client config.
- **Breaking — removed:** the `render` / `validate` CLI and the interactive
  HTML page (renderers, templates, layouts and components, the standalone
  Vite/Tailwind app, the React and browser parts of the core); the library
  exports (`"."`, `"./render"`); `examples/`; the icon setup — draw.io draws the
  AWS4 shapes natively, so no icon files are read.
- **Breaking — schemas:** the HTML-only fields are out of the contracts:
  `caption`, `tabs`, `layout`, `steps`, `languages`, `role`, `icon`, and the
  sequence narration (`desc`, `code`, `proof`, `tone`, `badge`, `autoplay`,
  `stepMs`). Calls that still send them work — the fields are ignored.
  `diagram_create` takes only `title` and `subtitle`, and
  `diagram_add_sequence` takes `pageName` / `pageId`. The `layout`, `app`,
  `spec` and `component` contracts are no longer published.
- **`validate_diagram`:** `MISSING_ICON` becomes `MISSING_SHAPE` — a service
  with no explicit `shape` whose name maps to no AWS4 shape; `STEP_BAD_REF` and
  `UNREACHABLE_STEP` are gone with `steps`.
- **Typed diagrams:** the specs only the HTML drew (`quadrant`, `venn`,
  `wardley`, `fishbone`, `flywheel`, `workflow` as a typed kind) are removed;
  the nine draw.io kinds remain.
- **`@aws-sample-live-diagram/core` is folded into `server/core`** and no
  longer published: no npm workspace, tsup build or release workflow.
- **Smaller install:** runtime dependencies are the MCP SDK, zod, elkjs and
  dagre; dev dependencies are esbuild, TypeScript, vitest, ajv and two type
  packages.
