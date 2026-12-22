// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Microsoft Azure: the img/lib/azure2 icons draw.io ships. A shape key is the
// icon's file name, snake_cased (compute/Function_Apps.svg → function_apps).
import { STENCILS } from "./stencils.generated.ts";
import { resolveKey } from "#domain/providers/resolve.ts";

const PATH = new Map<string, string>();
const BY_FOLDER: Record<string, string[]> = {};
for (const p of STENCILS) {
  const [folder, file] = p.split("/");
  const key = file.replace(/\.svg$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (PATH.has(key)) continue; // first folder wins
  PATH.set(key, p);
  (BY_FOLDER[folder] ??= []).push(key);
}
const KEYS: ReadonlySet<string> = new Set(PATH.keys());

// Marketing names whose icon file is named differently.
const ALIASES: Record<string, string> = {
  functions: "function_apps", function: "function_apps", function_app: "function_apps",
  app_service: "app_services", web_app: "app_services", web_apps: "app_services",
  sql: "sql_database", sql_db: "sql_database", sql_databases: "sql_database",
  cosmos_db: "azure_cosmos_db", cosmosdb: "azure_cosmos_db",
  blob_storage: "storage_accounts", storage: "storage_accounts", storage_account: "storage_accounts",
  event_grid: "event_grid_topics", event_hub: "event_hubs",
  api_management: "api_management_services", apim: "api_management_services",
  front_door: "front_doors", cdn: "front_doors",
  aks: "kubernetes_services", kubernetes_service: "kubernetes_services",
  container_registry: "container_registries", acr: "container_registries",
  container_apps: "container_app_environments", container_app: "container_app_environments", key_vault: "key_vaults",
  vnet: "virtual_networks", virtual_network: "virtual_networks",
  vm: "virtual_machine", virtual_machines: "virtual_machine",
  load_balancer: "load_balancers", application_gateway: "application_gateways",
  monitor: "monitor", application_insights: "application_insights", log_analytics: "log_analytics_workspaces",
  entra_id: "entra_identity", entra: "entra_identity", active_directory: "azure_active_directory", ad: "azure_active_directory",
  openai: "azure_openai", synapse: "azure_synapse_analytics", databricks: "azure_databricks",
  postgresql: "azure_database_postgresql_server", database_for_postgresql: "azure_database_postgresql_server",
  mysql: "azure_database_mysql_server", database_for_mysql: "azure_database_mysql_server",
  redis: "cache_redis", cache_for_redis: "cache_redis", logic_app: "logic_apps",
};

export const azure = {
  id: "azure" as const,
  resolve: (name: string | undefined) => resolveKey(name, KEYS, ALIASES, /^(microsoft\s+)?(azure\s+)?/),
  drawable: (key: string | undefined) => !!key && KEYS.has(key),
  iconStyle: (key: string) => `image;aspect=fixed;image=img/lib/azure2/${PATH.get(key)};`,
  shapes: (): Record<string, readonly string[]> => BY_FOLDER,
};
