// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Kubernetes: the resource icons draw.io ships (mxgraph.kubernetes.icon2 with
// a kubernetes2 prIcon: pod, svc, deploy, …).
import { STENCILS } from "./stencils.generated.ts";
import { resolveKey } from "#domain/providers/resolve.ts";

const KEYS: ReadonlySet<string> = new Set([...STENCILS].filter(k => !k.startsWith("kubernetes.")));
const ALIASES: Record<string, string> = {
  service: "svc", deployment: "deploy", ingress: "ing", statefulset: "sts", stateful_set: "sts",
  daemonset: "ds", daemon_set: "ds", replicaset: "rs", replica_set: "rs", configmap: "cm", config_map: "cm",
  persistent_volume: "pv", persistentvolume: "pv", persistent_volume_claim: "pvc", namespace: "ns",
  horizontal_pod_autoscaler: "hpa", service_account: "sa", serviceaccount: "sa", storage_class: "sc",
  network_policy: "netpol", cron_job: "cronjob", endpoints: "ep", api_server: "api", kube_apiserver: "api",
  scheduler: "sched", kube_proxy: "k_proxy", controller_manager: "c_m", volume: "vol", cluster_role: "c_role",
  role_binding: "rb", custom_resource_definition: "crd", pods: "pod",
};

export const k8s = {
  id: "k8s" as const,
  resolve: (name: string | undefined) => resolveKey(name, KEYS, ALIASES, /^(kubernetes\s+|k8s\s+)?/),
  drawable: (key: string | undefined) => !!key && KEYS.has(key),
  iconStyle: (key: string) => `fillColor=#326CE5;strokeColor=#ffffff;aspect=fixed;shape=mxgraph.kubernetes.icon2;prIcon=${key};`,
  shapes: (): Record<string, readonly string[]> => ({ all: [...KEYS] }),
};
