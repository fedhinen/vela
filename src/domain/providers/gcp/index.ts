// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Google Cloud: the "GCP Icons" sidebar library of draw.io. Each icon is an SVG
// inlined in its style; a shape key is the entry's title, snake_cased
// (Cloud Run → cloud_run, Pub/Sub → pub_sub).
import { CATALOG } from "./catalog.generated.ts";
import { resolveKey } from "#domain/providers/resolve.ts";

const IMAGE = new Map<string, string>();
const BY_PALETTE: Record<string, string[]> = {};
for (const [palette, entries] of Object.entries(CATALOG)) {
  for (const [, key, image] of entries) {
    if (IMAGE.has(key) || !image) continue; // first palette wins (Expanded Product Card Icons repeats some)
    IMAGE.set(key, image);
    (BY_PALETTE[palette] ??= []).push(key);
  }
}
const KEYS: ReadonlySet<string> = new Set(IMAGE.keys());

// Product names whose icon is titled differently.
const ALIASES: Record<string, string> = {
  gce: "compute_engine", vm: "compute_engine", gke: "kubernetes_engine", container_engine: "kubernetes_engine",
  google_kubernetes_engine: "kubernetes_engine", functions: "cloud_functions", run: "cloud_run",
  big_query: "bigquery", pubsub: "pub_sub", cloud_pubsub: "pub_sub", cloud_pub_sub: "pub_sub",
  gcs: "cloud_storage", storage: "cloud_storage", sql: "cloud_sql", spanner: "cloud_spanner",
  cloud_firestore: "firestore", bigtable: "cloud_bigtable", cloud_memorystore: "memorystore",
  load_balancing: "cloud_load_balancing", load_balancer: "cloud_load_balancing", cdn: "cloud_cdn",
  dns: "cloud_dns", armor: "cloudarmor", cloud_armor: "cloudarmor", nat: "cloud_nat", iam: "cloud_iam", vpn: "cloud_vpn",
  composer: "cloud_composer", scheduler: "cloud_scheduler", tasks: "cloud_tasks", endpoints: "cloud_endpoints",
  apigee: "apigee_api_platform", vertex_ai: "ai_platform", monitoring: "cloud_monitoring", logging: "cloud_logging",
  vpc: "virtual_private_cloud", kms: "key_management_service", cloud_kms: "key_management_service",
  traffic_director: "taffic_director", gpu: "cloud_gpu", tpu: "cloud_tpu", app_engine: "appengine",
};

export const gcp = {
  id: "gcp" as const,
  resolve: (name: string | undefined) => resolveKey(name, KEYS, ALIASES, /^(google\s+cloud\s+|google\s+|gcp\s+)?/),
  drawable: (key: string | undefined) => !!key && KEYS.has(key),
  iconStyle: (key: string) => `shape=image;aspect=fixed;imageAspect=0;editableCssRules=.*;image=${IMAGE.get(key)};`,
  shapes: (): Record<string, readonly string[]> => BY_PALETTE,
};
