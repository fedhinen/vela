# server/core — the diagram engine

The pure part the `.drawio` generators build on: group variants, membership,
the compound / flow / sequence layouts, the AWS icon and shape catalogs, the
document schemas and the typed-diagram specs. No Node APIs, no I/O.

The rest of `server/` reaches it only through three entries:

| Entry | What |
|---|---|
| `#core/index.ts` | Vocabulary (tones, `GROUP_VARIANTS`, `resolveGroupsAndMembership`, `DEFAULT_GEOMETRY`), `layoutFlow`, `layoutSequence`, `SERVICE_ICONS` / `SHAPE_ICONS` / `iconForService`, the document schemas, `planCompoundLayout`, `createCompoundLayout` |
| `#core/layout-engine.ts` | ELK / dagre compound layout (`elkLayout`, `layoutWithFallback`) and the engines behind it (`elkLayoutEngine`, `dagreLayeredEngine`) — the only modules importing `elkjs` / `dagre` |
| `#core/typed/index.ts` | The nine typed-diagram specs and their registry: `DIAGRAM_TYPES`, `validateTypedDiagram`, `exportTypeContracts`, `textW` / `wrapText`. See `domain/typed/README.md` |

## Layers

```
domain/            pure, deterministic: vocabulary, schemas, typed specs, layouts
ports/             types only: LayoutEngine, LayeredLayoutEngine
application/       createCompoundLayout over the LayoutEngine port (ELK with a dagre fallback)
adapters/layout/   elkjs and dagre behind those ports
index.ts, layout-engine.ts, typed/index.ts   the entries
```

`test/core-architecture.test.ts` enforces the rule: domain imports only
domain; ports import only domain types; application imports domain and ports;
the adapters are the only modules importing a package. Imports use `#core/…`
across directories and `./x.ts` within one.
