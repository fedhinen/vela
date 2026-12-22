# Typed diagrams — contract

A **typed diagram** is a diagram document whose body has `kind: '<type>'` (e.g. `er`, `gantt`).
Nine kinds: tree, layers, gantt, timeline, kanban, swimlane, journey, er, class. Each kind is two files:

| File | What |
|---|---|
| `packages/diagram-core/src/domain/typed/<kind>.ts` | **Spec** (domain) — pure TypeScript (`TypedDiagramSpec<KindDoc>` from `./validate`), no runtime imports. Validation and the JSON Schema `get_schema({ name: 'typed/<kind>' })` serves. |
| `server/domain/typed/drawio-<kind>.ts` | **Generator** (domain) — the document as draw.io cells. A kind that needs a graph layout takes `dagreLayeredEngine` from `@aws-sample-live-diagram/core/layout-engine`. |

Register the spec (and re-export its doc types) in `src/domain/typed/index.ts`, and the generator in `server/domain/typed/drawio-typed.ts`.

## Spec (`<kind>.ts`) — `const spec: TypedDiagramSpec<KindDoc> = { … }; export default spec`

| Field | Required | Notes |
|---|---|---|
| `kind`, `label`, `description`, `category` | yes | `label`/`description` in **pt-BR** (UI language). `category`: `process`, `structure`, `planning`, `data`, `software`, `business`. |
| `schema` | yes | JSON Schema of the body **without** `kind`/`title`/`subtitle` (those are added automatically). Subset only: `type`, `properties`, `required`, `additionalProperties:false`, `items`, `enum`, `anyOf`, `minItems`, `maxItems`. Use `additionalProperties:false` on every object. Add a pt-BR `description` to fields — the editor shows it as help. |
| `unique` | yes | Paths whose values must be unique, e.g. `['entities[].id']`. |
| `refs` | yes | Referential integrity: `[{ from: 'relations[].from', to: 'entities[].id' }]`. Path syntax: `a.b`, `list[].field`, `list[].arr[]`. Validated identically in the browser, MCP and Lambda. |
| `steps(doc) → number` | yes | Reveal steps (0 = static). Not drawn in the `.drawio`. |
| `empty(title) → doc` | yes | Starter document for "Novo diagrama" — a **realistic, good-looking example** (AWS / GenAI / public-sector flavour, pt-BR). Must pass validation. |
| `describe(doc) → string` | yes | Plain-text summary of the structure and the main items. |
| `samples` | optional | Array of extra example docs (without `kind`) shown in the dev gallery. |

Do **not** add a `check` function (the Lambda cannot mirror custom JS). Express rules with `schema` / `unique` / `refs`.

### Editor annotations (optional, inside `schema`)

The editor is generated from the schema. Hints:
- `'x-label': 'Entidades'` — section/field title (otherwise the key is used).
- `'x-item-title': 'label'` — which item field titles a row in an array list.
- `'x-ref': 'entities[].id'` — on a string (or array-of-strings items) field: render a select of existing ids.
- `'x-multiline': true` — textarea for long strings.

## Generator (`drawio-<kind>.ts`)

- Layout must be **deterministic** (no DOM measuring): use `textW(s, size)` / `wrapText(s, maxW, size)`.
- Colours from `server/domain/typed/style.ts` (`toneColor`, `paletteColor`, the neutral tokens).
- Test: `test/typed-drawio.test.ts` — the XML parses and carries one cell per element of `empty()`.
