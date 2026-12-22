// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Which resource a value points at, whatever the format wrote: a Terraform
// address (aws_x.y.arn, or the imported `aws_x__y__arn` placeholder), a
// CloudFormation logical id, an id, an ARN (also with %s / ${…} in it), a name,
// an ELB DNS name, an S3 origin domain… Every resource is indexed under all
// its identities; a value is broken into candidate tokens and looked up,
// restricted to the types the caller expects.
import type { RawResource } from "./model.ts";
import { at, leafStrings, lit, litAt, nameTag } from "./model.ts";

const IDENTITY_ATTRS = ["id", "arn", "name", "function_name", "bucket", "bucket_name", "table_name", "queue_name", "topic_name", "dns_name", "domain_name",
  "private_ip", "private_ip_address", "load_balancer_name", "target_group_name", "identifier", "db_instance_identifier", "cluster_identifier", "api_id",
  "rest_api_id", "user_pool_id", "instance_id", "vpc_id", "subnet_id", "nat_gateway_id", "internet_gateway_id", "route_table_id", "queue_url", "topic_arn",
  "function_arn", "load_balancer_arn", "target_group_arn", "web_acl_arn", "state_machine_arn", "aliases", "aliases.items", "distribution_config.aliases", "service_name", "cluster_name"];

/** Candidate identity tokens in a value (lower-cased). */
export function tokensOf(v: unknown): string[] {
  const out = new Set<string>();
  const add = (s: string | undefined) => { const t = s?.trim().replace(/^["']|["']$/g, "").toLowerCase(); if (t && t.length > 1 && t !== "*") out.add(t); };
  for (const raw of leafStrings(v)) {
    add(raw);
    for (const m of raw.matchAll(/"((?:[^"\\]|\\.)*)"/g)) add(m[1]);
    for (const m of raw.matchAll(/\b(aws_[a-z0-9_]+)\.([A-Za-z0-9_-]+)/g)) add(`${m[1]}.${m[2]}`);
    // terraform-import placeholders: aws_lambda_function__<label>__arn
    for (const m of raw.matchAll(/\b(aws_[a-z0-9_]+?)__([A-Za-z0-9_.-]+?)__[a-z_]+\b/g)) add(`${m[1]}.${m[2]}`);
    for (const m of raw.matchAll(/\$\{([A-Za-z0-9_.:-]+)\}/g)) { add(m[1]); add(m[1].split(".")[0]); }
    for (const m of raw.matchAll(/(?:dualstack\.)?(?:internal-)?([a-z0-9-]+?)-\d{6,}\.[a-z0-9-]+\.elb\.amazonaws\.com/gi)) add(m[1]);
    for (const m of raw.matchAll(/([a-z0-9.-]+?)\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com/gi)) add(m[1]);
    for (const m of raw.matchAll(/(?:loadbalancer|listener|targetgroup)[/_](?:app[/_]|net[/_])?([A-Za-z0-9-]+?)[/_][0-9a-f]{16}/g)) add(m[1]);
    for (const seg of raw.split(/[:/"'\s,()[\]{}=|]+/)) add(seg);
  }
  return [...out];
}

export class ResourceIndex {
  private readonly by = new Map<string, RawResource[]>();
  constructor(resources: readonly RawResource[]) {
    for (const r of resources) for (const k of identities(r)) {
      const l = this.by.get(k);
      if (!l) this.by.set(k, [r]); else if (!l.includes(r)) l.push(r);
    }
  }
  /** Resources of the given types that the value points at (first-found order). */
  find(v: unknown, types?: readonly string[], self?: RawResource): RawResource[] {
    const hits: RawResource[] = [];
    for (const t of tokensOf(v)) for (const r of this.by.get(t) ?? []) {
      if (r !== self && (!types || types.includes(r.type)) && !hits.includes(r)) hits.push(r);
    }
    return hits;
  }
  /** Same as find, over the values at several paths of a resource. */
  findAt(r: RawResource, paths: readonly string[], types?: readonly string[]): RawResource[] {
    const hits: RawResource[] = [];
    for (const p of paths) for (const x of p === "$self" ? [r] : this.find(at(r.attrs, p), types, r)) if (!hits.includes(x)) hits.push(x);
    return hits;
  }
}

/** Every string a resource can be referred to by (lower-cased). */
export function identities(r: RawResource): string[] {
  const ids = new Set<string>();
  const add = (s: string | undefined) => { const t = s?.trim().toLowerCase(); if (t && t.length > 1) ids.add(t); };
  add(`${r.type}.${r.name}`);
  add(r.name);
  // Imported labels often embed the id: "i-0abc…", "a-<api id>", "_hostedzone_Z123", "w-<uuid>"
  add(/^[a-z]{1,3}-(.+)$/.exec(r.name)?.[1]);
  add(/^_[a-z]+_(.+)$/.exec(r.name)?.[1]);
  add(r.id); add(r.arn);
  for (const s of [r.id, r.arn]) if (s) { add(s.split(/[:/]/).pop()); add(s.replace(/^\/hostedzone\//, "")); }
  for (const a of IDENTITY_ATTRS) for (const v of at(r.attrs, a)) {
    const s = lit(v) ?? (typeof v === "string" ? v : undefined);
    if (s) { add(s); add(s.split(/[:/]/).pop()); }
    // HCL lists of literals: aliases = ["a.com", "b.com"]
    if (typeof v === "string" && v.trim().startsWith("[")) for (const m of v.matchAll(/"([^"$]+)"/g)) add(m[1]);
  }
  add(nameTag(r.attrs));
  add(litAt(r.attrs, "name"));
  return [...ids];
}
