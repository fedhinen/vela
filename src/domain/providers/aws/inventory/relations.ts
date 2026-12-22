// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The relations an inventory draws, as data: each rule reads two sets of
// attribute paths on one resource ("$self" = the resource itself) and links
// what they resolve to. Attribute names are snake_case, so a rule covers
// Terraform, CloudFormation (properties snake-cased), AWS Config and CLI
// alike; alternative paths cover where the formats name things differently.
// Load balancers go through their target groups (lb → listener/rule → target
// group → instance / ECS service / IP), resolved in two hops.
import type { RawResource } from "./model.ts";
import { at, leafStrings } from "./model.ts";
import type { ResourceIndex } from "./resolve.ts";

export type EdgeType = "network" | "iam" | "event" | "data";
export interface RawEdge { from: RawResource; to: RawResource; type: EdgeType; unit?: string }

const LAMBDA = ["aws_lambda_function"];
const APIS = ["aws_api_gateway_rest_api", "aws_apigatewayv2_api"];
const TARGETS = ["aws_lambda_function", "aws_sfn_state_machine", "aws_sqs_queue", "aws_sns_topic", "aws_ecs_cluster", "aws_kinesis_stream", "aws_kinesis_firehose_delivery_stream", "aws_cloudwatch_event_bus"];

interface Rule { on: string[]; from: string[]; fromTypes: string[]; to: string[]; toTypes: string[]; type: EdgeType; unit?: string; name: string }

export const RULES: Rule[] = [
  { name: "lambda permission", on: ["aws_lambda_permission"], from: ["source_arn"], fromTypes: [...APIS, "aws_s3_bucket", "aws_sns_topic", "aws_cloudwatch_event_rule", "aws_cognito_user_pool"], to: ["function_name"], toTypes: LAMBDA, type: "event" },
  { name: "event source mapping", on: ["aws_lambda_event_source_mapping"], from: ["event_source_arn"], fromTypes: ["aws_sqs_queue", "aws_dynamodb_table", "aws_kinesis_stream", "aws_mq_broker"], to: ["function_name"], toTypes: LAMBDA, type: "event" },
  { name: "event target", on: ["aws_cloudwatch_event_target"], from: ["rule"], fromTypes: ["aws_cloudwatch_event_rule"], to: ["arn"], toTypes: TARGETS, type: "event" },
  { name: "event rule targets", on: ["aws_cloudwatch_event_rule"], from: ["$self"], fromTypes: [], to: ["targets.arn"], toTypes: TARGETS, type: "event" },
  { name: "s3 notification", on: ["aws_s3_bucket_notification"], from: ["bucket"], fromTypes: ["aws_s3_bucket"], to: ["lambda_function.lambda_function_arn", "topic.topic_arn", "queue.queue_arn"], toTypes: ["aws_lambda_function", "aws_sns_topic", "aws_sqs_queue"], type: "event" },
  { name: "s3 notification (inline)", on: ["aws_s3_bucket"], from: ["$self"], fromTypes: [], to: ["notification_configuration.lambda_configurations.function", "notification_configuration.topic_configurations.topic", "notification_configuration.queue_configurations.queue"], toTypes: ["aws_lambda_function", "aws_sns_topic", "aws_sqs_queue"], type: "event" },
  { name: "sns subscription", on: ["aws_sns_topic_subscription"], from: ["topic_arn"], fromTypes: ["aws_sns_topic"], to: ["endpoint"], toTypes: ["aws_sqs_queue", "aws_lambda_function"], type: "event" },
  { name: "api integration", on: ["aws_api_gateway_integration", "aws_api_gateway_method"], from: ["rest_api_id"], fromTypes: APIS, to: ["uri", "integration.uri"], toTypes: LAMBDA, type: "event" },
  { name: "http api integration", on: ["aws_apigatewayv2_integration"], from: ["api_id"], fromTypes: APIS, to: ["integration_uri"], toTypes: [...LAMBDA, "aws_lb"], type: "event" },
  { name: "waf association", on: ["aws_wafv2_web_acl_association"], from: ["web_acl_arn"], fromTypes: ["aws_wafv2_web_acl"], to: ["resource_arn"], toTypes: ["aws_lb", ...APIS, "aws_cognito_user_pool", "aws_appsync_graphql_api"], type: "iam" },
  { name: "cloudfront waf", on: ["aws_cloudfront_distribution"], from: ["web_acl_id", "distribution_config.web_acl_id"], fromTypes: ["aws_wafv2_web_acl"], to: ["$self"], toTypes: [], type: "iam" },
  { name: "cloudfront origin", on: ["aws_cloudfront_distribution"], from: ["$self"], fromTypes: [], to: ["origin.domain_name", "distribution_config.origins.domain_name", "origins.items.domain_name"], toTypes: ["aws_s3_bucket", "aws_lb"], type: "network" },
  { name: "dns record", on: ["aws_route53_record"], from: ["zone_id", "hosted_zone_id"], fromTypes: ["aws_route53_zone"], to: ["alias.name", "alias_target.dns_name", "records", "resource_records", "resource_records.value", "name"], toTypes: ["aws_lb", "aws_elb", "aws_cloudfront_distribution", "aws_instance", "aws_transfer_server", "aws_s3_bucket"], type: "network", unit: "records" },
];

const ELB_DNS = /(?:dualstack\.)?(?:internal-)?([a-z0-9-]+?)-\d{6,}\.[a-z0-9-]+\.elb\.amazonaws\.com/i;

export interface Relations { edges: RawEdge[]; unresolved: Record<string, number>; missingLbs: Map<string, RawResource[]> }

export function deriveRelations(resources: readonly RawResource[], idx: ResourceIndex): Relations {
  const edges: RawEdge[] = [];
  const unresolved: Record<string, number> = {};
  const missingLbs = new Map<string, RawResource[]>(); // DNS records aliasing a load balancer that does not exist
  const miss = (k: string) => { unresolved[k] = (unresolved[k] ?? 0) + 1; };

  for (const r of resources) {
    for (const rule of RULES) {
      if (!rule.on.includes(r.type)) continue;
      const from = rule.from.includes("$self") ? [r] : idx.findAt(r, rule.from, rule.fromTypes);
      const to = rule.to.includes("$self") ? [r] : idx.findAt(r, rule.to, rule.toTypes);
      if (!from.length) continue; // nothing on the source side: not this relation
      if (!to.length) {
        const hasValue = rule.to.some(p => at(r.attrs, p).length);
        if (!hasValue) continue;
        miss(rule.name);
        if (rule.name === "dns record") {
          const dns = rule.to.flatMap(p => leafStrings(at(r.attrs, p))).map(s => ELB_DNS.exec(s)?.[1]).find(Boolean);
          if (dns) { const l = missingLbs.get(dns.toLowerCase()) ?? []; l.push(...from); missingLbs.set(dns.toLowerCase(), l); }
        }
        continue;
      }
      for (const f of from) for (const t of to) if (f !== t) edges.push({ from: f, to: t, type: rule.type, unit: rule.unit });
    }
  }

  // Load balancers → targets, through target groups.
  const tgLbs = new Map<RawResource, Set<RawResource>>();
  const link = (tg: RawResource, lb: RawResource) => { const s = tgLbs.get(tg) ?? new Set(); s.add(lb); tgLbs.set(tg, s); };
  const TG = ["aws_lb_target_group"];
  for (const r of resources) {
    if (r.type === "aws_lb_listener") {
      const lbs = idx.findAt(r, ["load_balancer_arn"], ["aws_lb"]);
      for (const tg of idx.findAt(r, ["default_action.target_group_arn", "default_actions.target_group_arn", "default_action.forward.target_group.arn", "default_actions.forward_config.target_groups.target_group_arn"], TG)) for (const lb of lbs) link(tg, lb);
    } else if (r.type === "aws_lb_listener_rule") {
      const lbs = idx.findAt(r, ["listener_arn"], ["aws_lb_listener"]).flatMap(l => idx.findAt(l, ["load_balancer_arn"], ["aws_lb"]));
      // Imported Terraform names the listener by its ARN pieces: fall back to the load balancer itself.
      const lbs2 = lbs.length ? lbs : idx.findAt(r, ["listener_arn"], ["aws_lb"]);
      for (const tg of idx.findAt(r, ["action.target_group_arn", "actions.target_group_arn", "action.forward.target_group.arn", "actions.forward_config.target_groups.target_group_arn"], TG)) for (const lb of lbs2) link(tg, lb);
    } else if (r.type === "aws_lb_target_group") {
      for (const lb of idx.findAt(r, ["load_balancer_arns"], ["aws_lb"])) link(r, lb);
    }
  }
  const lbEdge = (tg: RawResource, target: RawResource) => { for (const lb of tgLbs.get(tg) ?? []) edges.push({ from: lb, to: target, type: "network" }); };
  const TARGET_TYPES = ["aws_instance", "aws_lambda_function"];
  for (const r of resources) {
    if (r.type === "aws_lb_target_group_attachment") {
      const targets = idx.findAt(r, ["target_id"], TARGET_TYPES);
      if (!targets.length && at(r.attrs, "target_id").length) miss("load balancer target");
      for (const tg of idx.findAt(r, ["target_group_arn"], TG)) for (const t of targets) lbEdge(tg, t);
    } else if (r.type === "aws_lb_target_group") {
      for (const t of idx.findAt(r, ["targets.id"], TARGET_TYPES)) lbEdge(r, t);
    } else if (r.type === "aws_ecs_service" || r.type === "aws_autoscaling_group") {
      for (const tg of idx.findAt(r, ["load_balancer.target_group_arn", "load_balancers.target_group_arn", "target_group_arns"], TG)) lbEdge(tg, r);
    }
  }

  // NAT gateway → the internet gateway of its VPC.
  const vpcOf = (r: RawResource) => idx.findAt(r, ["vpc_id"], ["aws_vpc"])[0] ?? idx.findAt(r, ["subnet_id"], ["aws_subnet"]).flatMap(s => idx.findAt(s, ["vpc_id"], ["aws_vpc"]))[0];
  const igwByVpc = new Map<RawResource, RawResource>();
  for (const r of resources) if (r.type === "aws_internet_gateway") { const v = idx.findAt(r, ["vpc_id", "attachments.vpc_id", "attachment.vpc_id"], ["aws_vpc"])[0]; if (v) igwByVpc.set(v, r); }
  for (const r of resources) if (r.type === "aws_nat_gateway") { const v = vpcOf(r), igw = v && igwByVpc.get(v); if (igw) edges.push({ from: r, to: igw, type: "network" }); }

  return { edges, unresolved, missingLbs };
}
