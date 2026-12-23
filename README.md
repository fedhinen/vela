<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-lockup-dark.svg">
    <img src="assets/logo-lockup.svg" alt="vela" width="336">
  </picture>
</p>

<p align="center"><b>Describe a system, get an editable draw.io diagram.</b></p>

# vela — draw.io diagrams over MCP

An [MCP](https://modelcontextprotocol.io/) server that turns a described system
into an **editable [draw.io](https://www.drawio.com/) file**: cloud
architectures with native icons, UML sequences, flows and nine typed diagrams.
Every tool writes `.drawio` (one page per view); `export_diagram` turns one
into PNG, SVG or PDF. No HTML, no icons to download, no build step.

- **Kubernetes · AWS · Google Cloud · Azure · IBM Cloud** — each service picks its vendor
  with `provider`, and one diagram can mix them for multicloud.
- **[Code mode](#code-mode)** — one `code` tool runs a JavaScript script over
  every tool, sandboxed in workerd.

> Provided "as is", for illustration and documentation. Review any diagram
> before you rely on it.

## Diagram types

| Type | Tool | Example |
|---|---|---|
| Architecture (AWS, Azure, Google Cloud, Kubernetes, IBM Cloud, multicloud) | `auto_generate_diagram` (`generate_diagram` for manual x/y) | [↓](#architecture) |
| UML sequence | `generate_sequence_diagram` (or `sequence` in `auto_generate_diagram`, as a second page) | [↓](#sequence) |
| Workflow | `generate_workflow_diagram` | [↓](#workflow) |
| Data flow (DFD) | `generate_dataflow_diagram` | [↓](#data-flow) |
| Lifecycle / state machine | `generate_lifecycle_diagram` | [↓](#lifecycle) |
| Tree, layers, Gantt, timeline, Kanban, journey, swimlane, ER, class | `generate_typed_diagram` with `diagram.kind` | [↓](#tree) |

## Install

Requires Node.js 22.19+. `npm ci` installs the dependencies and builds the
bundle `bin/vela-mcp.js` (the `prepare` script):

```bash
git clone https://github.com/fedhinen/vela.git && cd vela
npm ci
```

Point your MCP client at `bin/vela-mcp.js` with an absolute path:

```json
{
  "mcpServers": {
    "vela-diagram": {
      "command": "node",
      "args": ["/absolute/path/to/vela/bin/vela-mcp.js"]
    }
  }
}
```

`export_diagram` additionally needs the [draw.io desktop](https://www.drawio.com/)
CLI on the `PATH` (`xvfb-run` on headless Linux).

### As a Claude Code plugin

The repo is a Claude Code plugin and its own marketplace: `.claude-plugin/`,
`.mcp.json` (resolved through `${CLAUDE_PLUGIN_ROOT}`) and the
`skills/vela-diagram/` skill, which tells the agent which view and tool fit a
request.

```
/plugin marketplace add fedhinen/vela
/plugin install vela-diagram@vela-diagram
```

Then run `npm ci` once in the installed plugin directory: it installs the
dependencies and builds `bin/vela-mcp.js`, which `.mcp.json` starts.

## Tools

| Tool | Purpose |
|------|---------|
| `auto_generate_diagram` | Architecture `.drawio`, auto-laid-out (ELK) — the main one. `shape` may be omitted (deduced from the service name); `sequence` adds a UML sequence page |
| `generate_diagram` | Architecture `.drawio` with manual x/y positions |
| `validate_diagram` | Lint services / connections / groups: dangling endpoints, duplicate ids, services with no drawable icon, broken parents, group cycles (stable rule codes, optional auto-repair) |
| `generate_sequence_diagram` | UML sequence `.drawio` in one call |
| `generate_workflow_diagram` · `generate_dataflow_diagram` · `generate_lifecycle_diagram` | Flows in one call |
| `generate_typed_diagram` | One typed diagram; `diagram` follows `get_schema({ name: "typed/<kind>" })` and an invalid one is refused with the spec's messages |
| `export_diagram` | `.drawio` → PNG / SVG / PDF (draw.io CLI) |
| `list_shapes` | The shape names of a provider (`aws`, `azure`, `gcp`, `k8s`, `ibm`); every icon is listed in [docs/ICONS.md](docs/ICONS.md) |
| `get_schema` | Any published contract (also served as `schema://<name>` resources) |

11 tools in all ([code mode](#code-mode) serves 3 instead). Every input is
described by a JSON Schema served by `get_schema` (and as `schema://<name>`
resources).

## Code mode

Start the server with `VELA_CODE_MODE=1` and it serves `code`, `save_snippet`
and `delete_snippet` in place of the tools above (Cloudflare's
`@cloudflare/codemode` durable runtime). Off by default.

```json
{
  "mcpServers": {
    "vela-code": {
      "command": "node",
      "args": ["/absolute/path/to/vela/bin/vela-mcp.js"],
      "env": { "VELA_CODE_MODE": "1" }
    }
  }
}
```

`code` takes a plain JavaScript async arrow function:

- `vela.<tool>(args)` calls a tool and returns its result (JSON parsed when it
  is JSON, else the text); an error or invalid arguments throw.
- `codemode.search(query)` finds tools and snippets; `codemode.describe("vela.<tool>")`
  returns a tool's input as TypeScript.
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

The answer is `{ executionId, result, logs? }`; `save_snippet({ name,
executionId, description? })` keeps a script that worked. Snippets live in
`VELA_CODEMODE_DIR` (default `$XDG_DATA_HOME/vela/codemode`, i.e.
`~/.local/share/vela/codemode`) across restarts. Scripts run
in workerd through Miniflare: no network, no filesystem, only `vela.*` and
`codemode.*`, 60 s per script (a script that hangs restarts the sandbox). The
`schema://` resources are not served in this mode; use `vela.get_schema`.

## Architecture: groups and nesting

Single VPC: set `subnet: "public" | "private"` per service and the
`AWS Cloud → VPC → subnet` tree is derived. Anything else (multi-VPC,
multi-account, AZs, on-prem): declare `groups` (`id`, `label`, `parent?`,
`variant`) and point services at one with `parentId`. Variants: `aws-cloud`,
`region`, `vpc`, `public-subnet`, `private-subnet`, `availability-zone`,
`account`, `organization`, `auto-scaling-group`, `group`,
`corporate-data-center`, `on-premises`; `azure-cloud`, `azure-subscription`,
`azure-resource-group`, `azure-region`, `azure-vnet`, `azure-subnet`;
`gcp-cloud`, `gcp-project`, `gcp-region`, `gcp-zone`, `gcp-vpc`; `k8s-cluster`,
`k8s-namespace`, `k8s-node`; `ibm-cloud`, `ibm-region`, `ibm-zone`, `ibm-vpc`,
`ibm-subnet`, `ibm-resource-group`. A service takes `provider` (`aws` by default,
`azure`, `gcp`, `k8s`, `ibm`) and that vendor's service name (`"Azure Functions"`,
`"Cloud Run"`, `"Deployment"`). Azure icons are the `img/lib/azure2/*.svg`
images draw.io ships: they show in draw.io (desktop, web, VS Code) and in
`export_diagram` output, but a viewer that is not draw.io may leave them
blank. Third-party actors take
`external: true`; connections take a `type` (`network`, `iam`, `event`, `data`)
that sets their colour and dash.

## Examples

One call per type; each writes the file named in `outputPath`.

### Architecture

`auto_generate_diagram`

```json
{
  "title": "Orders API",
  "outputPath": "/tmp/orders.drawio",
  "services": [
    {"id": "api", "service": "Amazon API Gateway", "category": "networking", "shape": "api_gateway"},
    {"id": "fn", "service": "AWS Lambda", "category": "compute", "subnet": "private", "shape": "lambda"},
    {"id": "db", "service": "Amazon DynamoDB", "category": "database", "subnet": "private", "shape": "dynamodb"}
  ],
  "connections": [
    {"id": "c1", "source": "api", "target": "fn", "type": "event", "label": "Invoke"},
    {"id": "c2", "source": "fn", "target": "db", "type": "data", "label": "PutItem"}
  ]
}
```

### Sequence

`generate_sequence_diagram`

```json
{
  "title": "Sign-in",
  "outputPath": "/tmp/signin.drawio",
  "participants": [
    {"id": "u", "label": "User", "actor": true},
    {"id": "app", "label": "App"},
    {"id": "idp", "label": "Amazon Cognito"}
  ],
  "events": [
    {"kind": "message", "id": "m1", "from": "u", "to": "app", "label": "Sign in"},
    {"kind": "message", "id": "m2", "from": "app", "to": "idp", "label": "InitiateAuth"},
    {"kind": "message", "id": "m3", "from": "idp", "to": "app", "label": "Tokens", "arrow": "reply"}
  ],
  "fragments": [
    {"kind": "opt", "label": "MFA enabled", "startId": "m2", "endId": "m3"}
  ]
}
```

### Workflow

`generate_workflow_diagram`

```json
{
  "title": "Refund",
  "outputPath": "/tmp/refund.drawio",
  "nodes": [
    {"id": "s", "label": "Request", "kind": "start"},
    {"id": "d", "label": "Under $100?", "kind": "decision"},
    {"id": "a", "label": "Auto-approve", "kind": "task"},
    {"id": "r", "label": "Manual review", "kind": "task"},
    {"id": "e", "label": "Refunded", "kind": "end"}
  ],
  "edges": [
    {"id": "e1", "from": "s", "to": "d"},
    {"id": "e2", "from": "d", "to": "a", "label": "yes", "kind": "branch"},
    {"id": "e3", "from": "d", "to": "r", "label": "no", "kind": "branch"},
    {"id": "e4", "from": "a", "to": "e"},
    {"id": "e5", "from": "r", "to": "e"}
  ]
}
```

### Data flow

`generate_dataflow_diagram`

```json
{
  "title": "Clickstream",
  "outputPath": "/tmp/clicks.drawio",
  "nodes": [
    {"id": "web", "label": "Browser", "kind": "external"},
    {"id": "ingest", "label": "Ingest", "kind": "process"},
    {"id": "lake", "label": "Data lake", "kind": "datastore"}
  ],
  "edges": [
    {"id": "e1", "from": "web", "to": "ingest", "label": "events"},
    {"id": "e2", "from": "ingest", "to": "lake", "label": "Parquet"}
  ]
}
```

### Lifecycle

`generate_lifecycle_diagram`

```json
{
  "title": "Order",
  "outputPath": "/tmp/order-states.drawio",
  "nodes": [
    {"id": "i", "label": "", "kind": "initial"},
    {"id": "p", "label": "Pending", "kind": "state"},
    {"id": "c", "label": "Paid?", "kind": "choice"},
    {"id": "s", "label": "Shipped", "kind": "state"},
    {"id": "f", "label": "", "kind": "final"}
  ],
  "edges": [
    {"id": "e1", "from": "i", "to": "p"},
    {"id": "e2", "from": "p", "to": "c"},
    {"id": "e3", "from": "c", "to": "s", "label": "yes"},
    {"id": "e4", "from": "c", "to": "p", "label": "retry", "kind": "back"},
    {"id": "e5", "from": "s", "to": "f"}
  ]
}
```

### Tree

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/org.drawio",
  "diagram": {
    "kind": "tree",
    "title": "Accounts",
    "nodes": [
      {"id": "root", "label": "Management"},
      {"id": "sec", "label": "Security", "parent": "root"},
      {"id": "wl", "label": "Workloads", "parent": "root"},
      {"id": "prod", "label": "Prod", "parent": "wl"}
    ]
  }
}
```

### Layers

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/stack.drawio",
  "diagram": {
    "kind": "layers",
    "title": "Platform",
    "layers": [
      {"id": "ui", "label": "Experience", "items": ["Web", "Mobile"]},
      {"id": "svc", "label": "Services", "items": ["Orders", "Payments"]},
      {"id": "data", "label": "Data", "items": ["DynamoDB", "S3"]}
    ]
  }
}
```

### Gantt

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/plan.drawio",
  "diagram": {
    "kind": "gantt",
    "title": "Migration",
    "tasks": [
      {"id": "a", "label": "Landing zone", "start": "2027-01-04", "end": "2027-01-22"},
      {"id": "b", "label": "Data migration", "start": "2027-01-25", "durationDays": 30, "dependsOn": ["a"]},
      {"id": "c", "label": "Cutover", "start": "2027-03-01", "milestone": true, "dependsOn": ["b"]}
    ]
  }
}
```

### Timeline

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/history.drawio",
  "diagram": {
    "kind": "timeline",
    "title": "Releases",
    "events": [
      {"id": "v1", "date": "2026-03", "label": "v1"},
      {"id": "v2", "date": "2026-09", "label": "v2", "desc": "Multi-region"}
    ]
  }
}
```

### Kanban

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/board.drawio",
  "diagram": {
    "kind": "kanban",
    "title": "Sprint 12",
    "columns": [
      {"id": "todo", "label": "To do"},
      {"id": "doing", "label": "Doing", "limit": 2},
      {"id": "done", "label": "Done"}
    ],
    "cards": [
      {"id": "k1", "column": "todo", "title": "WAF rules"},
      {"id": "k2", "column": "doing", "title": "Cache layer", "owner": "Ana"},
      {"id": "k3", "column": "done", "title": "CI pipeline"}
    ]
  }
}
```

### Journey

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/journey.drawio",
  "diagram": {
    "kind": "journey",
    "title": "Checkout",
    "stages": [{"id": "find", "label": "Find"}, {"id": "buy", "label": "Buy"}],
    "steps": [
      {"id": "s1", "stage": "find", "label": "Search", "emotion": 1},
      {"id": "s2", "stage": "buy", "label": "Pay", "emotion": -1, "pains": ["Slow 3-D Secure"]}
    ]
  }
}
```

### Swimlane

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/onboarding.drawio",
  "diagram": {
    "kind": "swimlane",
    "title": "Onboarding",
    "lanes": [{"id": "hr", "label": "HR"}, {"id": "it", "label": "IT"}],
    "steps": [
      {"id": "a", "lane": "hr", "label": "Offer signed", "col": 0, "type": "start"},
      {"id": "b", "lane": "it", "label": "Create account", "col": 1},
      {"id": "c", "lane": "hr", "label": "Day one", "col": 2, "type": "end"}
    ],
    "flows": [{"from": "a", "to": "b"}, {"from": "b", "to": "c"}]
  }
}
```

### ER

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/model.drawio",
  "diagram": {
    "kind": "er",
    "title": "Orders",
    "entities": [
      {"id": "cust", "label": "Customer", "columns": [{"name": "id", "type": "uuid", "pk": true}, {"name": "email", "type": "text"}]},
      {"id": "ord", "label": "Order", "columns": [{"name": "id", "type": "uuid", "pk": true}, {"name": "customer_id", "type": "uuid", "fk": true}]}
    ],
    "relations": [
      {"from": "cust", "to": "ord", "fromCard": "1", "toCard": "0..*", "label": "places"}
    ]
  }
}
```

### Class

`generate_typed_diagram`

```json
{
  "outputPath": "/tmp/classes.drawio",
  "diagram": {
    "kind": "class",
    "title": "Payments",
    "classes": [
      {"id": "pm", "name": "PaymentMethod", "stereotype": "interface", "methods": ["charge(amount)"]},
      {"id": "card", "name": "Card", "attributes": ["last4: string"]}
    ],
    "relations": [{"from": "card", "to": "pm", "type": "realization"}]
  }
}
```

## Development

```bash
npm ci                     # dependencies + build (dev: esbuild, typescript, vitest, ajv)
npm run typecheck          # strict tsc over src/
npm run build              # bundle src/ into bin/vela-mcp.js (not committed)
npm test                   # build, then vitest
npm start                  # run the server over stdio
npm run score              # layout scores of test/fixtures/scenarios (Node ≥ 22.18)
```

`npm run score -- <dir> --png` leaves the `.drawio` files (and PNGs, with
draw.io desktop installed) in `<dir>`; `--baseline` rewrites the baseline that
`test/layout-quality.test.ts` enforces. `scripts/build-catalogs.mjs`
regenerates the provider icon catalogs: it needs draw.io desktop, `npx` and
Node ≥ 22.18.

The code is a hexagonal layout under `src/` — see
[docs/architecture.md](docs/architecture.md) — and the agent-facing authoring
rules are in [AGENTS.md](AGENTS.md).

## License

MIT-0, see [LICENSE](LICENSE). Third-party notices (including `elkjs`, under
EPL-2.0) are in [THIRD-PARTY-LICENSES](THIRD-PARTY-LICENSES).
