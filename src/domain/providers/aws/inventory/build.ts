// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// RawResources (any format) → an inventory in auto_generate_diagram's shape:
// AWS Cloud → region → VPC → subnets (public when routed to an internet
// gateway), resources in their subnet / VPC, everything else in one container
// per service ("Amazon S3 (86)"), and the counted types folded into one icon
// each. Connections come from relations.ts, deduplicated with a count.
import type { RawResource } from "./model.ts";
import { at, lit, litAt, nameTag } from "./model.ts";
import { KINDS } from "./catalog.ts";
import type { NodeKind } from "./catalog.ts";
import { ResourceIndex } from "./resolve.ts";
import { deriveRelations, RULES } from "./relations.ts";
import type { EdgeType } from "./relations.ts";

export interface InventoryService { id: string; service: string; label?: string; shape: string; category: NodeKind["category"]; parentId?: string }
export interface InventoryGroup { id: string; label: string; parent?: string; variant: string }
export interface InventoryConnection { id: string; source: string; target: string; type: EdgeType; label?: string }
export interface Inventory {
  services: InventoryService[];
  groups: InventoryGroup[];
  connections: InventoryConnection[];
  /** Resources read, per format. */
  formats: Record<string, number>;
  /** Resource types read but not drawn, with how many. */
  ignoredTypes: Record<string, number>;
  /** Relations whose other end was not found, per relation. */
  unresolved: Record<string, number>;
}

const SUBNET_PATHS = ["subnet_id", "subnet_ids", "subnets", "vpc_config.subnet_ids", "network_configuration.subnets", "network_configuration.awsvpc_configuration.subnets",
  "vpc_zone_identifier", "subnet_mapping.subnet_id", "subnet_mappings.subnet_id", "availability_zones.subnet_id", "db_subnet_group.subnets.subnet_identifier"];
const VPC_PATHS = ["vpc_id", "vpc_config.vpc_id", "attachment.vpc_id", "attachments.vpc_id", "vpc_options.vpc_id", "requester_vpc_info.vpc_id"];

// Read for relations and placement, never drawn: not reported as ignored.
const LINK_TYPES = new Set([...RULES.flatMap(r => r.on), "aws_lb_listener", "aws_lb_listener_rule", "aws_lb_target_group", "aws_lb_target_group_attachment",
  "aws_route_table", "aws_route_table_association", "aws_route", "aws_db_subnet_group", "aws_internet_gateway_attachment"]);

const short = (s: string, n = 28) => (s.length <= n ? s : s.slice(0, n - 1) + "…");

/** Same resource seen twice (Terraform + a CLI dump): keep one, fill missing attributes. */
function dedupe(resources: readonly RawResource[]): RawResource[] {
  const seen = new Map<string, RawResource>();
  for (const r of resources) {
    const key = `${r.type}|${(r.arn || r.id || r.name).toLowerCase()}`;
    const prev = seen.get(key);
    if (!prev) { seen.set(key, { ...r, attrs: { ...r.attrs } }); continue; }
    for (const [k, v] of Object.entries(r.attrs)) if (!(k in prev.attrs)) prev.attrs[k] = v;
    prev.id ??= r.id; prev.arn ??= r.arn;
  }
  return [...seen.values()];
}

function displayName(r: RawResource, kind: NodeKind | undefined): string {
  for (const p of kind?.nameAttrs ?? []) {
    for (const v of at(r.attrs, p)) {
      const s = lit(v) ?? (typeof v === "string" && v.trim().startsWith("[") ? /"([^"$]+)"/.exec(v)?.[1] : undefined);
      if (s) return s;
    }
  }
  return nameTag(r.attrs) || litAt(r.attrs, "name") || r.name;
}

export function buildInventory(input: readonly RawResource[], opts: { region?: string } = {}): Inventory {
  const resources = dedupe(input);
  const idx = new ResourceIndex(resources);
  const formats: Record<string, number> = {};
  for (const r of input) formats[r.format] = (formats[r.format] ?? 0) + 1;

  const groups: InventoryGroup[] = [
    { id: "cloud", label: "AWS Cloud", variant: "aws-cloud" },
    { id: "region", label: opts.region || "Region", parent: "cloud", variant: "region" },
  ];
  const groupOf = new Map<RawResource, string>();

  // VPCs and subnets.
  const vpcs = resources.filter(r => r.type === "aws_vpc");
  vpcs.forEach((v, i) => {
    const id = `vpc-${i + 1}`;
    groupOf.set(v, id);
    const label = ["VPC", nameTag(v.attrs), litAt(v.attrs, "cidr_block")].filter(Boolean).join(" · ");
    groups.push({ id, label, parent: "region", variant: "vpc" });
  });
  const publicSubnets = publicSubnetSet(resources, idx);
  const subnets = resources.filter(r => r.type === "aws_subnet");
  const vpcOfSubnet = new Map<RawResource, RawResource | undefined>();
  subnets.forEach((s, i) => {
    const vpc = idx.findAt(s, ["vpc_id"], ["aws_vpc"])[0];
    vpcOfSubnet.set(s, vpc);
    const id = `subnet-${i + 1}`;
    groupOf.set(s, id);
    const az = litAt(s.attrs, "availability_zone") ?? /"%s([a-z])"|\b[a-z]{2}-[a-z]+-\d([a-z])\b/.exec(String(at(s.attrs, "availability_zone")[0] ?? ""))?.slice(1).find(Boolean);
    const label = [nameTag(s.attrs) || s.id || s.name, litAt(s.attrs, "cidr_block"), az].filter(Boolean).join(" · ");
    groups.push({ id, label, parent: (vpc && groupOf.get(vpc)) || "region", variant: publicSubnets.has(s) ? "public-subnet" : "private-subnet" });
  });

  // Nodes.
  const services: InventoryService[] = [];
  const nodeOf = new Map<RawResource, string>();
  const typeGroup = new Map<string, InventoryGroup>();
  const counts = new Map<string, number>();
  const ignoredTypes: Record<string, number> = {};
  const outsideCount = new Map<string, number>();

  const subnetOf = (r: RawResource): RawResource | undefined => {
    const s = idx.findAt(r, SUBNET_PATHS, ["aws_subnet"])[0];
    if (s) return s;
    const sg = idx.findAt(r, ["db_subnet_group_name", "db_subnet_group.db_subnet_group_name"], ["aws_db_subnet_group"])[0];
    return sg ? idx.findAt(sg, ["subnet_ids", "subnet_id_list"], ["aws_subnet"])[0] : undefined;
  };

  for (const r of resources) {
    const kind = KINDS[r.type];
    if (!kind) { if (!LINK_TYPES.has(r.type)) ignoredTypes[r.type] = (ignoredTypes[r.type] ?? 0) + 1; continue; }
    if (kind.role === "container") continue;
    if (kind.role === "count") {
      counts.set(r.type, (counts.get(r.type) ?? 0) + 1);
      nodeOf.set(r, `count-${r.type}`);
      continue;
    }
    const subnet = kind.vpcLevel ? undefined : subnetOf(r);
    const vpc = subnet ? vpcOfSubnet.get(subnet) : idx.findAt(r, VPC_PATHS, ["aws_vpc"])[0] ?? (kind.vpcLevel ? subnetOf(r) && vpcOfSubnet.get(subnetOf(r)!) : undefined);
    let parentId = (subnet && groupOf.get(subnet)) || (vpc && groupOf.get(vpc));
    if (!parentId) {
      parentId = `type-${r.type}`;
      if (!typeGroup.has(r.type)) { const g = { id: parentId, label: kind.label, parent: "region", variant: "group" }; typeGroup.set(r.type, g); groups.push(g); }
      outsideCount.set(r.type, (outsideCount.get(r.type) ?? 0) + 1);
    }
    const id = `n${services.length + 1}`;
    nodeOf.set(r, id);
    const detail = kind.detail?.map(p => litAt(r.attrs, p)).find(Boolean);
    services.push({ id, service: short(displayName(r, kind)), label: detail, shape: kind.shape, category: kind.category, parentId });
  }
  for (const [t, g] of typeGroup) g.label = `${KINDS[t].label} (${outsideCount.get(t)})`;

  if (counts.size) {
    groups.push({ id: "counts", label: "Governance and counts", parent: "region", variant: "group" });
    for (const [t, n] of counts) services.push({ id: `count-${t}`, service: KINDS[t].label, label: String(n), shape: KINDS[t].shape, category: KINDS[t].category, parentId: "counts" });
  }

  // Relations.
  const rel = deriveRelations(resources, idx);
  if (rel.missingLbs.size) {
    groups.push({ id: "missing", label: "Missing targets (DNS to a load balancer that does not exist)", parent: "region", variant: "group" });
  }
  const conn = new Map<string, InventoryConnection & { n: number; unit?: string }>();
  const addConn = (source: string, target: string, type: EdgeType, unit?: string) => {
    if (source === target) return;
    const k = `${source}|${target}|${type}`;
    const c = conn.get(k);
    if (c) c.n++; else conn.set(k, { id: `e${conn.size + 1}`, source, target, type, n: 1, unit });
  };
  for (const e of rel.edges) {
    const s = nodeOf.get(e.from), t = nodeOf.get(e.to);
    if (s && t) addConn(s, t, e.type, e.unit);
  }
  for (const [name, zones] of rel.missingLbs) {
    const id = `missing-${name}`;
    services.push({ id, service: name, label: "does not exist", shape: "elastic_load_balancing", category: "security", parentId: "missing" });
    for (const z of zones) { const s = nodeOf.get(z); if (s) addConn(s, id, "network", "records"); }
  }
  const connections = [...conn.values()].map(({ n, unit, ...c }) => (n > 1 ? { ...c, label: `${n} ${unit ?? "×"}` } : c));

  return { services, groups, connections, formats, ignoredTypes, unresolved: rel.unresolved };
}

/** Subnets routed to an internet gateway (or launching with public IPs). */
function publicSubnetSet(resources: readonly RawResource[], idx: ResourceIndex): Set<RawResource> {
  const IGW = ["aws_internet_gateway"];
  const isIgwRoute = (v: unknown) => idx.find(v, IGW).length > 0 || /\bigw-[0-9a-f]+/.test(JSON.stringify(v ?? ""));
  const publicRts = new Set<RawResource>();
  for (const r of resources) {
    if (r.type === "aws_route_table" && isIgwRoute([...at(r.attrs, "route"), ...at(r.attrs, "routes")])) publicRts.add(r);
    if (r.type === "aws_route" && isIgwRoute(at(r.attrs, "gateway_id"))) for (const rt of idx.findAt(r, ["route_table_id"], ["aws_route_table"])) publicRts.add(rt);
  }
  const out = new Set<RawResource>();
  for (const r of resources) {
    if (r.type === "aws_route_table_association" && idx.findAt(r, ["route_table_id"], ["aws_route_table"]).some(rt => publicRts.has(rt))) for (const s of idx.findAt(r, ["subnet_id"], ["aws_subnet"])) out.add(s);
    if (r.type === "aws_route_table" && publicRts.has(r)) for (const s of idx.findAt(r, ["associations.subnet_id"], ["aws_subnet"])) out.add(s);
    if (r.type === "aws_subnet" && lit(at(r.attrs, "map_public_ip_on_launch")[0]) === "true") out.add(r);
  }
  return out;
}
