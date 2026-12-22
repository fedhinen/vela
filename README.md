# vela — draw.io diagrams over MCP

An [MCP](https://modelcontextprotocol.io/) server that turns a described system
into an **editable [draw.io](https://www.drawio.com/) file**: AWS architectures
with native AWS4 shapes, UML sequences, flows and nine typed diagrams. Every
tool writes `.drawio` (one page per view); `export_diagram` turns one into
PNG, SVG or PDF. No HTML, no icons to download, no build step.

> Provided "as is", for illustration and documentation. Review any diagram
> before you rely on it.

## Diagram types

| Type | Tool | Example |
|---|---|---|
| AWS architecture | `auto_generate_diagram` (or the `diagram_*` drafts; `generate_diagram` for manual x/y) | [↓](#architecture) |
| UML sequence | `generate_sequence_diagram` (or `sequence_*`; `diagram_add_sequence` adds it as a page of an architecture) | [↓](#sequence) |
| Workflow | `generate_workflow_diagram` (or `workflow_*`) | [↓](#workflow) |
| Data flow (DFD) | `generate_dataflow_diagram` (or `dataflow_*`) | [↓](#data-flow) |
| Lifecycle / state machine | `generate_lifecycle_diagram` (or `lifecycle_*`) | [↓](#lifecycle) |
| Tree, layers, Gantt, timeline, Kanban, journey, swimlane, ER, class | `generate_typed_diagram` with `diagram.kind` | [↓](#tree) |

## Install

Requires Node.js 18+. `npm ci` installs the dependencies and builds the
bundle `dist/mcp-server.js` (the `prepare` script):

```bash
git clone https://github.com/fedhinen/vela.git && cd vela
npm ci
```

Point your MCP client at `dist/mcp-server.js` with an absolute path:

```json
{
  "mcpServers": {
    "vela-diagram": {
      "command": "node",
      "args": ["/absolute/path/to/vela/dist/mcp-server.js"]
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
dependencies and builds `dist/mcp-server.js`, which `.mcp.json` starts.

## Tools

| Tool | Purpose |
|------|---------|
| `auto_generate_diagram` | Architecture `.drawio`, auto-laid-out (ELK) — the main one |
| `import_inventory` | Account inventory `.drawio` (grid) with relations, read from Terraform, CloudFormation/CDK, AWS Config or AWS CLI files |
| `generate_diagram` | Architecture `.drawio` with manual x/y positions |
| `diagram_create` | Start an architecture draft; returns a `draftId` |
| `diagram_add_services` · `diagram_add_connections` · `diagram_add_groups` | Append to a draft (`shape` may be omitted: it is deduced from the service name) |
| `diagram_add_sequence` | Add a UML sequence to a draft, written as an extra page |
| `diagram_render` | Validate a draft and write it as a multi-page `.drawio` |
| `validate_diagram` | Lint services / connections / groups: dangling endpoints, duplicate ids, missing AWS4 shapes, broken parents, group cycles (stable rule codes, optional auto-repair) |
| `generate_sequence_diagram` | UML sequence `.drawio` in one call |
| `sequence_create` · `sequence_add_participants` · `sequence_add_messages` · `sequence_add_notes` · `sequence_add_fragments` · `sequence_add_groups` · `sequence_render` | The same, in stages |
| `generate_workflow_diagram` · `generate_dataflow_diagram` · `generate_lifecycle_diagram` | Flows in one call |
| `<type>_create` · `<type>_add_nodes` · `<type>_add_edges` · `<type>_render` | Flows in stages (`<type>` = `workflow`, `dataflow`, `lifecycle`) |
| `generate_typed_diagram` | One typed diagram; `diagram` follows `get_schema({ name: "typed/<kind>" })` and an invalid one is refused with the spec's messages |
| `export_diagram` | `.drawio` → PNG / SVG / PDF (draw.io CLI) |
| `list_shapes` | The AWS4 shape names |
| `get_schema` | Any published contract (also served as `schema://<name>` resources) |

37 tools in all (the flow rows stand for 3 × 5). Every input is described by a
JSON Schema served by `get_schema` (and as `schema://<name>` resources).

## Architecture: groups and nesting

Single VPC: set `subnet: "public" | "private"` per service and the
`AWS Cloud → VPC → subnet` tree is derived. Anything else (multi-VPC,
multi-account, AZs, on-prem): declare `groups` (`id`, `label`, `parent?`,
`variant`) and point services at one with `parentId`. Variants: `aws-cloud`,
`region`, `vpc`, `public-subnet`, `private-subnet`, `availability-zone`,
`account`, `organization`, `auto-scaling-group`, `group`,
`corporate-data-center`, `on-premises`. Third-party actors take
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
npm run build              # bundle src/ into dist/mcp-server.js (not committed)
npm test                   # build, then vitest
npm start                  # run the server over stdio
```

The code is a hexagonal layout under `src/` — see
[docs/architecture.md](docs/architecture.md) — and the agent-facing authoring
rules are in [AGENTS.md](AGENTS.md).

## License

MIT-0, see [LICENSE](LICENSE). Third-party notices (including `elkjs`, under
EPL-2.0) are in [THIRD-PARTY-LICENSES](THIRD-PARTY-LICENSES).
