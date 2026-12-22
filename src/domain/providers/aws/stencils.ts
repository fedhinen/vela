// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The draw.io stencil a catalog shape name is drawn with. draw.io draws a
// resIcon only when a stencil of that exact name exists (else an empty box);
// several current AWS service names live there under an older stencil name.
import { STENCILS } from "./stencils.generated.ts";

const RENAMED: Readonly<Record<string, string>> = {
  acm: "certificate_manager_3",
  amazon_q: "q",
  apigateway: "api_gateway",
  application_migration_service: "cloudendure_migration",
  appconfig: "app_config",
  appstream_2: "appstream_20",
  augmented_ai_a2i: "augmented_ai",
  billing_conductor: "custom_billing_manager",
  cdk: "cloud_development_kit",
  data_firehose: "kinesis_data_firehose",
  dcv: "nice_dcv",
  dms: "database_migration_service",
  drs: "cloudendure_disaster_recovery",
  ec2_auto_scaling: "auto_scaling2",
  elastic_disaster_recovery: "cloudendure_disaster_recovery",
  elemental_appliances_and_software: "elemental",
  elemental_conductor: "elemental",
  elemental_delta: "elemental",
  elemental_live: "elemental",
  elemental_server: "elemental",
  express_workflows: "express_workflow",
  fault_injection_service: "fault_injection_simulator",
  fis: "fault_injection_simulator",
  firehose: "kinesis_data_firehose",
  fsx_for_wfs: "fsx_for_windows_file_server",
  fsx_lustre: "fsx_for_lustre",
  fsx_ontap: "fsx_for_netapp_ontap",
  fsx_openzfs: "fsx_for_openzfs",
  gamelift_servers: "gamelift",
  grafana: "managed_service_for_grafana",
  health_dashboard: "personal_health_dashboard",
  healthomics: "omics",
  iam: "identity_and_access_management",
  iam_identity_center: "single_sign_on",
  image_builder: "ec2_image_builder",
  infrastructure_composer: "application_composer",
  interactive_video_service: "interactive_video",
  iot_1_click: "iot_1click",
  iot_greengrass: "greengrass",
  managed_flink: "managed_service_for_apache_flink",
  managed_grafana: "managed_service_for_grafana",
  managed_streaming_for_apache_kafka: "managed_streaming_for_kafka",
  marketplace_light: "marketplace",
  memorydb: "memorydb_for_redis",
  mgn: "cloudendure_migration",
  msk_flink: "managed_service_for_apache_flink",
  mwaa: "managed_workflows_for_apache_airflow",
  neuron: "neuron_ml_sdk",
  opensearch_service: "elasticsearch_service",
  outposts_servers: "outposts_1u_and_2u_servers",
  pinpoint_apis: "pinpoint",
  private_ca: "private_certificate_authority",
  prometheus: "managed_service_for_prometheus",
  qldb: "quantum_ledger_database",
  ram: "resource_access_manager",
  sagemaker_ai: "sagemaker",
  simple_notification_service: "sns",
  simple_queue_service: "sqs",
  simple_storage_service_glacier: "glacier",
  sso: "single_sign_on",
  workdocs_sdk: "workdocs",
  x_ray: "xray",
};

/** The aws4 stencil `shape` is drawn with, or undefined when draw.io has none. */
export function stencilOf(shape: string | undefined): string | undefined {
  if (!shape) return undefined;
  const s = shape.toLowerCase();
  return STENCILS.has(s) ? s : RENAMED[s];
}
