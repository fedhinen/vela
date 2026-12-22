// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Structured formats → RawResource[]:
//   Terraform JSON  `terraform show -json` (plan or state) and raw .tfstate v4
//   CloudFormation  templates in JSON or YAML (CDK synth output included); the
//                   intrinsics Ref / GetAtt / Sub / Join become plain strings
//                   naming the logical id, which the resolver then matches
//   AWS Config      configuration items (resourceType, configuration, relationships)
//   AWS CLI         describe-* / list-* outputs, recognized by their root key
import { parse as parseYaml, Scalar, YAMLMap, YAMLSeq } from "yaml";
import type { InventoryFormat, RawResource } from "#domain/providers/aws/inventory/model.ts";
import { snakeKeys } from "#domain/providers/aws/inventory/model.ts";
import { CFN_TO_TF } from "#domain/providers/aws/inventory/catalog.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : v == null ? undefined : typeof v === "number" ? String(v) : undefined);

// ── Terraform JSON ──────────────────────────────────────────────────────────

function tfModule(m: unknown, source: string, out: RawResource[]) {
  if (!isObj(m)) return;
  for (const r of (m.resources as unknown[]) || []) {
    if (!isObj(r) || r.mode === "data" || !String(r.type).startsWith("aws_")) continue;
    const values = isObj(r.values) ? r.values : {};
    out.push({ type: String(r.type), name: String(r.name) + (r.index != null ? `[${String(r.index)}]` : ""), id: str(values.id), arn: str(values.arn), attrs: values, format: "terraform-json", source });
  }
  for (const c of (m.child_modules as unknown[]) || []) tfModule(c, source, out);
}

export function parseTerraformJson(doc: Obj, source: string): RawResource[] {
  const out: RawResource[] = [];
  if (isObj(doc.values)) tfModule((doc.values as Obj).root_module, source, out);
  else if (isObj(doc.planned_values)) tfModule((doc.planned_values as Obj).root_module, source, out);
  else if (Array.isArray(doc.resources)) { // .tfstate v4
    for (const r of doc.resources) {
      if (!isObj(r) || r.mode === "data" || !String(r.type).startsWith("aws_")) continue;
      ((r.instances as unknown[]) || []).forEach((inst, i, all) => {
        const a = isObj(inst) && isObj(inst.attributes) ? inst.attributes : {};
        out.push({ type: String(r.type), name: String(r.name) + (all.length > 1 ? `[${i}]` : ""), id: str(a.id), arn: str(a.arn), attrs: a, format: "terraform-json", source });
      });
    }
  }
  return out;
}

// ── CloudFormation ──────────────────────────────────────────────────────────

/** Intrinsic functions → the strings they name (a logical id, or a template). */
function intrinsics(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(intrinsics);
  if (!isObj(v)) return v;
  const keys = Object.keys(v);
  if (keys.length === 1) {
    const [k] = keys, x = v[k];
    if (k === "Ref") return String(x);
    if (k === "Fn::GetAtt") return Array.isArray(x) ? String(x[0]) : String(x).split(".")[0];
    if (k === "Fn::Sub") return Array.isArray(x) ? String(x[0]) : String(x);
    if (k === "Fn::Join" && Array.isArray(x)) return (Array.isArray(x[1]) ? x[1] : []).map(p => { const s = intrinsics(p); return typeof s === "string" ? s : JSON.stringify(s); }).join(String(x[0]));
    if (k === "Fn::ImportValue" || k === "Fn::Select" || k === "Fn::If") return intrinsics(x);
  }
  return Object.fromEntries(Object.entries(v).map(([a, b]) => [a, intrinsics(b)]));
}

export function parseCloudFormation(doc: Obj, source: string): RawResource[] {
  const out: RawResource[] = [];
  for (const [logical, r] of Object.entries(isObj(doc.Resources) ? doc.Resources : {})) {
    if (!isObj(r)) continue;
    const type = CFN_TO_TF[String(r.Type)];
    if (!type) continue;
    const props = snakeKeys(intrinsics(r.Properties ?? {})) as Obj;
    out.push({ type, name: logical, attrs: props, format: "cloudformation", source });
  }
  return out;
}

/** YAML with the short-form intrinsics (!Ref, !GetAtt, !Sub, …) as their long form. */
export function parseCfnYaml(text: string): unknown {
  const tag = (name: string, fn: string, kind: "scalar" | "seq") => ({
    tag: `!${name}`,
    collection: kind === "seq" ? ("seq" as const) : undefined,
    resolve: (v: unknown) => {
      const val = v instanceof YAMLSeq ? v.toJSON() : v instanceof Scalar ? v.value : v instanceof YAMLMap ? v.toJSON() : v;
      return { [fn]: name === "GetAtt" && typeof val === "string" ? val.split(".") : val };
    },
  });
  const names: [string, string][] = [["Ref", "Ref"], ["GetAtt", "Fn::GetAtt"], ["Sub", "Fn::Sub"], ["Join", "Fn::Join"], ["ImportValue", "Fn::ImportValue"], ["Select", "Fn::Select"], ["If", "Fn::If"], ["Split", "Fn::Split"], ["FindInMap", "Fn::FindInMap"], ["GetAZs", "Fn::GetAZs"], ["Base64", "Fn::Base64"], ["Equals", "Fn::Equals"], ["Not", "Fn::Not"], ["And", "Fn::And"], ["Or", "Fn::Or"], ["Condition", "Condition"], ["Cidr", "Fn::Cidr"]];
  const customTags = names.flatMap(([n, f]) => [tag(n, f, "scalar"), tag(n, f, "seq"), { ...tag(n, f, "scalar"), collection: "map" as const }]);
  return parseYaml(text, { customTags, uniqueKeys: false, logLevel: "silent" } as unknown as Parameters<typeof parseYaml>[1]);
}

// ── AWS Config ──────────────────────────────────────────────────────────────

function configItem(it: Obj, source: string): RawResource | null {
  const type = CFN_TO_TF[String(it.resourceType)];
  if (!type) return null;
  let conf = it.configuration;
  if (typeof conf === "string") { try { conf = JSON.parse(conf); } catch { conf = {}; } }
  const attrs = snakeKeys(isObj(conf) ? conf : {}) as Obj;
  if (it.tags) attrs.tags = it.tags;
  // Containment and links Config states explicitly.
  for (const rel of (it.relationships as unknown[]) || []) {
    if (!isObj(rel)) continue;
    const rt = CFN_TO_TF[String(rel.resourceType)], rid = str(rel.resourceId);
    if (!rid) continue;
    if (rt === "aws_subnet" && /contained in/i.test(String(rel.relationshipName))) attrs.subnet_id ??= rid;
    else if (rt === "aws_vpc" && /contained in/i.test(String(rel.relationshipName))) attrs.vpc_id ??= rid;
  }
  return { type, name: str(it.resourceName) || str(it.resourceId) || "?", id: str(it.resourceId), arn: str(it.arn) || str(it.ARN), attrs, format: "aws-config", source };
}

export function parseAwsConfig(doc: unknown, source: string): RawResource[] {
  const items: unknown[] = Array.isArray(doc) ? doc
    : isObj(doc) && Array.isArray(doc.configurationItems) ? doc.configurationItems
      : isObj(doc) && Array.isArray(doc.Results) ? doc.Results.map(r => { try { return typeof r === "string" ? JSON.parse(r) : r; } catch { return null; } })
        : isObj(doc) && doc.resourceType ? [doc] : [];
  return items.flatMap(it => (isObj(it) ? [configItem(it, source)] : [])).filter((r): r is RawResource => !!r);
}

// ── AWS CLI ─────────────────────────────────────────────────────────────────

interface CliShape { type: string; items: (d: Obj) => unknown[]; name: string[]; id?: string[]; arn?: string[] }
const list = (k: string) => (d: Obj) => (Array.isArray(d[k]) ? (d[k] as unknown[]) : []);
const CLI: Record<string, CliShape> = {
  Reservations: { type: "aws_instance", items: d => list("Reservations")(d).flatMap(r => (isObj(r) && Array.isArray(r.Instances) ? r.Instances : [])), name: [], id: ["InstanceId"] },
  LoadBalancers: { type: "aws_lb", items: list("LoadBalancers"), name: ["LoadBalancerName"], arn: ["LoadBalancerArn"] },
  TargetGroups: { type: "aws_lb_target_group", items: list("TargetGroups"), name: ["TargetGroupName"], arn: ["TargetGroupArn"] },
  Functions: { type: "aws_lambda_function", items: list("Functions"), name: ["FunctionName"], arn: ["FunctionArn"] },
  Buckets: { type: "aws_s3_bucket", items: list("Buckets"), name: ["Name"] },
  HostedZones: { type: "aws_route53_zone", items: list("HostedZones"), name: ["Name"], id: ["Id"] },
  Vpcs: { type: "aws_vpc", items: list("Vpcs"), name: [], id: ["VpcId"] },
  Subnets: { type: "aws_subnet", items: list("Subnets"), name: [], id: ["SubnetId"], arn: ["SubnetArn"] },
  RouteTables: { type: "aws_route_table", items: list("RouteTables"), name: [], id: ["RouteTableId"] },
  InternetGateways: { type: "aws_internet_gateway", items: list("InternetGateways"), name: [], id: ["InternetGatewayId"] },
  NatGateways: { type: "aws_nat_gateway", items: list("NatGateways"), name: [], id: ["NatGatewayId"] },
  DBInstances: { type: "aws_db_instance", items: list("DBInstances"), name: ["DBInstanceIdentifier"], arn: ["DBInstanceArn"] },
  DBClusters: { type: "aws_rds_cluster", items: list("DBClusters"), name: ["DBClusterIdentifier"], arn: ["DBClusterArn"] },
  Topics: { type: "aws_sns_topic", items: list("Topics"), name: [], arn: ["TopicArn"] },
  stateMachines: { type: "aws_sfn_state_machine", items: list("stateMachines"), name: ["name"], arn: ["stateMachineArn"] },
  UserPools: { type: "aws_cognito_user_pool", items: list("UserPools"), name: ["Name"], id: ["Id"] },
  WebACLs: { type: "aws_wafv2_web_acl", items: list("WebACLs"), name: ["Name"], id: ["Id"], arn: ["ARN"] },
  TableNames: { type: "aws_dynamodb_table", items: d => list("TableNames")(d).map(n => ({ TableName: n })), name: ["TableName"] },
  QueueUrls: { type: "aws_sqs_queue", items: d => list("QueueUrls")(d).map(u => ({ QueueUrl: u, QueueName: String(u).split("/").pop() })), name: ["QueueName"] },
  DistributionList: { type: "aws_cloudfront_distribution", items: d => (isObj(d.DistributionList) && Array.isArray(d.DistributionList.Items) ? d.DistributionList.Items : []), name: ["DomainName"], id: ["Id"], arn: ["ARN"] },
  items: { type: "aws_api_gateway_rest_api", items: d => list("items")(d).filter(x => isObj(x) && "rootResourceId" in x), name: ["name"], id: ["id"] },
  Items: { type: "aws_apigatewayv2_api", items: d => list("Items")(d).filter(x => isObj(x) && "ApiEndpoint" in x), name: ["Name"], id: ["ApiId"] },
};
const first = (o: Obj, keys: string[] | undefined) => { for (const k of keys || []) if (o[k] != null) return String(o[k]); return undefined; };

/** Route 53 records and target health carry their parent's id in the file (wrapper key or file name). */
function cliSpecial(doc: Obj, source: string): RawResource[] {
  const out: RawResource[] = [];
  if (Array.isArray(doc.ResourceRecordSets)) {
    const zone = str(doc.HostedZoneId) || /Z[0-9A-Z]{8,}/.exec(source)?.[0];
    doc.ResourceRecordSets.forEach((r, i) => {
      if (!isObj(r)) return;
      out.push({ type: "aws_route53_record", name: `${String(r.Name)}#${i}`, attrs: { ...(snakeKeys(r) as Obj), zone_id: zone }, format: "aws-cli", source });
    });
  }
  if (Array.isArray(doc.TargetHealthDescriptions)) {
    const tg = str(doc.TargetGroupArn) || str(doc.arn);
    doc.TargetHealthDescriptions.forEach((t, i) => {
      if (!isObj(t) || !tg) return;
      const target = isObj(t.Target) ? t.Target : {};
      out.push({ type: "aws_lb_target_group_attachment", name: `${tg}#${i}`, attrs: { target_group_arn: tg, target_id: str(target.Id), port: target.Port, health: isObj(t.TargetHealth) ? str(t.TargetHealth.State) : undefined }, format: "aws-cli", source });
    });
  }
  return out;
}

export function parseAwsCli(doc: Obj, source: string): RawResource[] {
  const out = cliSpecial(doc, source);
  for (const [key, sh] of Object.entries(CLI)) {
    if (!(key in doc)) continue;
    for (const it of sh.items(doc)) {
      if (!isObj(it)) continue;
      const attrs = snakeKeys(it) as Obj;
      out.push({ type: sh.type, name: first(it, sh.name) || first(it, sh.id) || first(it, sh.arn) || "?", id: first(it, sh.id), arn: first(it, sh.arn), attrs, format: "aws-cli", source });
    }
  }
  return out;
}

// ── detection ───────────────────────────────────────────────────────────────

/** Which structured format a parsed document is, if any. */
export function detectStructured(doc: unknown): InventoryFormat | null {
  if (Array.isArray(doc)) return doc.some(x => isObj(x) && "resourceType" in x) ? "aws-config" : null;
  if (!isObj(doc)) return null;
  if (isObj(doc.Resources) || "AWSTemplateFormatVersion" in doc) return "cloudformation";
  if ("format_version" in doc && (isObj(doc.values) || isObj(doc.planned_values))) return "terraform-json";
  if ("terraform_version" in doc && Array.isArray(doc.resources)) return "terraform-json";
  if ("resourceType" in doc || Array.isArray(doc.configurationItems) || (Array.isArray(doc.Results) && doc.Results.some(r => typeof r === "string" && r.includes("resourceType")))) return "aws-config";
  if (Object.keys(CLI).some(k => k in doc) || "ResourceRecordSets" in doc || "TargetHealthDescriptions" in doc) return "aws-cli";
  return null;
}

export function parseStructured(doc: unknown, format: InventoryFormat, source: string): RawResource[] {
  switch (format) {
    case "terraform-json": return parseTerraformJson(doc as Obj, source);
    case "cloudformation": return parseCloudFormation(doc as Obj, source);
    case "aws-config": return parseAwsConfig(doc, source);
    case "aws-cli": return parseAwsCli(doc as Obj, source);
    default: return [];
  }
}
