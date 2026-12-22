# Changelog

All notable changes to vela (formerly the AWS Architecture Diagram MCP server) are documented here.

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
