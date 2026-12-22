// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Google Cloud: the mxgraph.gcp2 stencils (product icons) draw.io ships.
import { STENCILS } from "./stencils.generated.ts";
import { resolveKey } from "#domain/providers/resolve.ts";

// Product names whose stencil is named differently.
const ALIASES: Record<string, string> = {
  gce: "compute_engine", vm: "compute_engine", gke: "container_engine", kubernetes_engine: "container_engine",
  google_kubernetes_engine: "container_engine", functions: "cloud_functions", run: "cloud_run",
  bigquery: "bigquery", big_query: "bigquery", pub_sub: "cloud_pubsub", pubsub: "cloud_pubsub",
  gcs: "cloud_storage", storage: "cloud_storage", sql: "cloud_sql", spanner: "cloud_spanner",
  firestore: "cloud_firestore", bigtable: "cloud_bigtable", memorystore: "cloud_memorystore",
  load_balancing: "cloud_load_balancing", load_balancer: "cloud_load_balancing", cdn: "cloud_cdn",
  dns: "cloud_dns", armor: "cloud_armor", nat: "cloud_nat", iam: "cloud_iam", vpn: "cloud_vpn",
  dataflow: "cloud_dataflow", dataproc: "cloud_dataproc", composer: "cloud_composer",
  scheduler: "cloud_scheduler", tasks: "cloud_tasks", endpoints: "cloud_endpoints",
  apigee: "apigee_api_platform", vertex_ai: "cloud_machine_learning", ai_platform: "cloud_machine_learning",
  artifact_registry: "container_registry", monitoring: "cloud_monitoring", logging: "logging",
};

export const gcp = {
  id: "gcp" as const,
  resolve: (name: string | undefined) => resolveKey(name, STENCILS, ALIASES, /^(google\s+cloud\s+|google\s+|gcp\s+)?/),
  drawable: (key: string | undefined) => !!key && STENCILS.has(key),
  iconStyle: (key: string) => `fillColor=#4285F4;strokeColor=none;aspect=fixed;shape=mxgraph.gcp2.${key};`,
  shapes: (): Record<string, readonly string[]> => ({ all: [...STENCILS] }),
};
