# Changelog

All notable changes to vela (formerly the AWS Architecture Diagram MCP server) are documented here.

## [Unreleased]

## [3.2.0] — 2026-12-23

- **Added — IBM Cloud:** `provider: "ibm"` draws from draw.io's IBM Cloud
  library (`mxgraph.ibm_cloud`); the sidebar titles resolve (`"Virtual
  Server"`, `"Kubernetes Service"`, `"Key Protect"`…). Containers `ibm-cloud`,
  `ibm-region`, `ibm-zone`, `ibm-vpc`, `ibm-subnet`, `ibm-resource-group`.
- **Changed — Google Cloud uses GCP Icons:** `provider: "gcp"` draws the
  "GCP Icons" library (SVGs inlined in the style) instead of the gcp2
  stencils. Service names resolve as before; shape keys follow the icon
  titles (`cloud_pubsub` → `pub_sub`, `container_engine` → `kubernetes_engine`).
- **Docs — icon catalog:** `docs/ICONS.md` lists every entry of the AWS, Azure,
  Kubernetes, GCP Icons and IBM Cloud libraries (title → shape key), generated
  with `node scripts/build-catalogs.mjs` from the installed draw.io.

## [3.1.1] — 2026-12-23

- **Changed — code mode snippets follow XDG:** the default `VELA_CODEMODE_DIR`
  is now `$XDG_DATA_HOME/vela/codemode` (`~/.local/share/vela/codemode`)
  instead of `~/.vela/codemode`. To keep saved snippets:
  `mkdir -p ~/.local/share/vela && mv ~/.vela/codemode ~/.local/share/vela/`.

## [3.1.0] — 2026-12-22

- **Docs — logo:** `assets/logo.svg` (a sail drawn as a diagram: three nodes,
  three edges) and light / dark lockups, shown at the top of the README. The
  README documents code mode and the Kubernetes, AWS, Google Cloud and Azure
  providers.
- **Added — code mode:** `VELA_CODE_MODE=1` serves `code`, `save_snippet`
  and `delete_snippet` (Cloudflare's `@cloudflare/codemode` durable runtime):
  the agent writes a JS async arrow function calling `vela.<tool>(args)`,
  discovers tools with `codemode.search` / `describe` and reruns saved
  scripts with `codemode.run`. Scripts run in workerd through Miniflare (no
  network, no fs, 60 s; a hung script restarts the sandbox); snippets persist
  in `VELA_CODEMODE_DIR` (default `~/.vela/codemode`). Off by default.
- **Breaking — Node ≥ 22.19:** required by Miniflare (code mode). New
  dependencies: `@cloudflare/codemode`, `miniflare` (installs workerd,
  ~150 MB).
- **Breaking — `import_inventory` removed:** the server no longer reads
  Terraform, CloudFormation, AWS Config or AWS CLI files. The agent builds
  `services` / `groups` / `connections` the way that fits (a script, `terraform
  show -json`, docs, the user) and calls `auto_generate_diagram`. The `yaml`
  dependency is gone with it. 11 tools remain.
- **Layout — alignment:** after ELK, icons within 24 px of a shared axis are
  put on it (10 px grid), containers grow to hold their contents and sibling
  containers share their edges (a stacked column stretches to its
  neighbour's height); routes follow their icons and stay orthogonal. Two new
  scores, `nearMisses` and `uneven`, are 0 on every architecture scenario
  (were up to 18 and 5); area +3–5%.
- **Layout — back edges:** an arrow ELK lays out against the flow is laid
  out again reversed and kept when the routes get shorter (three-tier: edge
  length −33%, no loop around the VPC).
- **Added — multicloud:** a service takes `provider` (`aws` default, `azure`,
  `gcp`, `k8s`) and is drawn with the icons draw.io ships for it; providers mix
  in one diagram. New container variants `azure-*`, `gcp-*`, `k8s-*`;
  `list_shapes` takes `provider`; `MISSING_SHAPE` is checked per provider.
- **Fixed — blank icons:** 51 AWS shapes named a stencil draw.io does not have
  and rendered as empty boxes (SQS, SNS, IAM, ACM, X-Ray…). They now map to
  the stencil draw.io has; the two with none were removed.
- **Layout:** ELK's routes are drawn as computed (edge ends pinned), icon
  names and edge labels are reserved as ELK labels, spacing is tighter
  (area −37%, edge length −24% on the serverless scenario), and workflow /
  dataflow / lifecycle are laid out with ELK too (orthogonal, no diagonals).
  Top→bottom architectures put names right of the icons.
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
