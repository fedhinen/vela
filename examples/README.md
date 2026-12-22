# Examples

Each JSON is a spec for the `render` CLI (`render examples/<name>.json --out <name>.html`),
which builds the self-contained interactive HTML page. The MCP tools write
`.drawio` instead (see the README).

> Icons must be installed first (`./scripts/fetch-icons.sh`). Without them the
> nodes render with category-colored initials.

## serverless-api.json

API Gateway + Lambda + DynamoDB behind CloudFront, single VPC. Shows `role`,
typed connections and `subnet` placement.

## multi-vpc-hybrid.json

On-prem data center connected to **two VPCs** inside a prod **account** — uses
explicit `groups` with nesting (`account → vpc → private-subnet`) and
`external`/`parentId` placement. The topology a fixed hierarchy can't express.

## event-bus-radial.json

EventBridge as a hub with six consumers, using `"direction": "RADIAL"` for a
hub-and-spoke layout.

---

Try the toolbar in any generated diagram: **flow** play/step, **PNG** and
**.drawio** export, and the **IaC** handoff.
