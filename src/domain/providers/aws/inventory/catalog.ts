// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// What each canonical (Terraform) resource type becomes in an inventory:
//   node       drawn as an AWS icon
//   container  vpc / subnet rectangle
//   count      folded into one icon per type with a count (IAM roles, log groups…)
//   (absent)   not drawn: link resources feed relations.ts, the rest is ignored
// plus the CloudFormation / AWS Config type → canonical type map.

export type Category = "compute" | "storage" | "database" | "networking" | "security" | "integration" | "analytics" | "ai" | "management" | "general";

export interface NodeKind {
  role: "node" | "container" | "count";
  shape: string;
  category: Category;
  /** Display name of the type, also the label of its out-of-VPC container. */
  label: string;
  /** Attributes naming the resource (first literal wins), before the Name tag and the label. */
  nameAttrs?: string[];
  /** Attribute shown as the italic second line (instance type, engine…). */
  detail?: string[];
  /** Drawn at VPC level rather than in a subnet. */
  vpcLevel?: boolean;
}

const N = (shape: string, category: Category, label: string, extra: Partial<NodeKind> = {}): NodeKind => ({ role: "node", shape, category, label, ...extra });
const C = (shape: string, category: Category, label: string): NodeKind => ({ role: "count", shape, category, label });

export const KINDS: Record<string, NodeKind> = {
  aws_vpc: { role: "container", shape: "vpc", category: "networking", label: "VPC", nameAttrs: ["cidr_block"] },
  aws_subnet: { role: "container", shape: "vpc", category: "networking", label: "Subnet" },

  aws_instance: N("ec2", "compute", "Amazon EC2", { detail: ["instance_type"] }),
  aws_lambda_function: N("lambda", "compute", "AWS Lambda", { nameAttrs: ["function_name"], detail: ["runtime"] }),
  aws_ecs_service: N("fargate", "compute", "Amazon ECS services", { nameAttrs: ["service_name"] }),
  aws_ecs_cluster: N("ecs", "compute", "Amazon ECS clusters", { nameAttrs: ["cluster_name"] }),
  aws_ecr_repository: N("ecr", "compute", "Amazon ECR", { nameAttrs: ["repository_name"] }),
  aws_autoscaling_group: N("auto_scaling", "compute", "EC2 Auto Scaling", { nameAttrs: ["auto_scaling_group_name"] }),
  aws_elastic_beanstalk_environment: N("elastic_beanstalk", "compute", "Elastic Beanstalk"),
  aws_eks_cluster: N("eks", "compute", "Amazon EKS"),

  aws_s3_bucket: N("s3", "storage", "Amazon S3", { nameAttrs: ["bucket", "bucket_name"] }),
  aws_efs_file_system: N("elastic_file_system", "storage", "Amazon EFS"),

  aws_dynamodb_table: N("dynamodb", "database", "Amazon DynamoDB", { nameAttrs: ["table_name"] }),
  aws_db_instance: N("rds", "database", "Amazon RDS", { nameAttrs: ["identifier", "db_instance_identifier"], detail: ["instance_class", "db_instance_class", "engine"] }),
  aws_rds_cluster: N("aurora", "database", "Amazon Aurora", { nameAttrs: ["cluster_identifier", "db_cluster_identifier"], detail: ["engine"] }),
  aws_elasticache_cluster: N("elasticache", "database", "Amazon ElastiCache", { nameAttrs: ["cluster_id"] }),
  aws_elasticache_replication_group: N("elasticache", "database", "Amazon ElastiCache", { nameAttrs: ["replication_group_id"] }),
  aws_redshift_cluster: N("redshift", "database", "Amazon Redshift", { nameAttrs: ["cluster_identifier"] }),
  aws_docdb_cluster: N("documentdb_with_mongodb_compatibility", "database", "Amazon DocumentDB"),

  aws_lb: N("application_load_balancer", "networking", "Elastic Load Balancing", { nameAttrs: ["name", "load_balancer_name"], vpcLevel: true }),
  aws_elb: N("classic_load_balancer", "networking", "Classic Load Balancer", { nameAttrs: ["name", "load_balancer_name"], vpcLevel: true }),
  aws_nat_gateway: N("nat_gateway", "networking", "NAT Gateway"),
  aws_internet_gateway: N("internet_gateway", "networking", "Internet Gateway", { vpcLevel: true }),
  aws_vpn_gateway: N("vpn_gateway", "networking", "VPN Gateway", { vpcLevel: true }),
  aws_vpc_endpoint: N("endpoints", "networking", "VPC Endpoints", { nameAttrs: ["service_name"], vpcLevel: true }),
  aws_vpc_peering_connection: N("peering", "networking", "VPC Peering", { vpcLevel: true }),
  aws_ec2_transit_gateway: N("transit_gateway", "networking", "Transit Gateway"),
  aws_cloudfront_distribution: N("cloudfront", "networking", "Amazon CloudFront", { nameAttrs: ["aliases", "distribution_config.aliases", "aliases.items", "comment", "domain_name"] }),
  aws_route53_zone: N("route_53", "networking", "Amazon Route 53", { nameAttrs: ["name"] }),
  aws_api_gateway_rest_api: N("api_gateway", "networking", "Amazon API Gateway"),
  aws_apigatewayv2_api: N("api_gateway", "networking", "Amazon API Gateway"),

  aws_sqs_queue: N("sqs", "integration", "Amazon SQS", { nameAttrs: ["name", "queue_name"] }),
  aws_sns_topic: N("sns", "integration", "Amazon SNS", { nameAttrs: ["name", "topic_name"] }),
  aws_sfn_state_machine: N("step_functions", "integration", "AWS Step Functions", { nameAttrs: ["name", "state_machine_name"] }),
  aws_cloudwatch_event_bus: N("eventbridge", "integration", "Amazon EventBridge"),
  aws_mq_broker: N("mq", "integration", "Amazon MQ", { nameAttrs: ["broker_name"] }),
  aws_appsync_graphql_api: N("appsync", "integration", "AWS AppSync"),
  aws_transfer_server: N("transfer_family", "integration", "AWS Transfer Family"),
  aws_kinesis_stream: N("kinesis_data_streams", "analytics", "Amazon Kinesis", { nameAttrs: ["name", "stream_name"] }),
  aws_kinesis_firehose_delivery_stream: N("kinesis_data_firehose", "analytics", "Amazon Data Firehose", { nameAttrs: ["name", "delivery_stream_name"] }),

  aws_cognito_user_pool: N("cognito", "security", "Amazon Cognito", { nameAttrs: ["name", "user_pool_name"] }),
  aws_wafv2_web_acl: N("waf", "security", "AWS WAF", { nameAttrs: ["name"], detail: ["scope"] }),
  aws_acm_certificate: N("certificate_manager", "security", "AWS Certificate Manager", { nameAttrs: ["domain_name"] }),
  aws_secretsmanager_secret: N("secrets_manager", "security", "AWS Secrets Manager", { nameAttrs: ["name"] }),

  aws_glue_job: N("glue", "analytics", "AWS Glue", { nameAttrs: ["name"] }),
  aws_athena_workgroup: N("athena", "analytics", "Amazon Athena", { nameAttrs: ["name"] }),
  aws_dms_replication_instance: N("database_migration_service", "analytics", "AWS DMS"),
  aws_opensearch_domain: N("elasticsearch_service", "analytics", "Amazon OpenSearch", { nameAttrs: ["domain_name"] }),
  aws_bedrockagent_agent: N("bedrock", "ai", "Amazon Bedrock", { nameAttrs: ["agent_name"] }),
  aws_sagemaker_endpoint: N("sagemaker", "ai", "Amazon SageMaker"),

  aws_cloudwatch_event_rule: C("eventbridge", "integration", "EventBridge rules"),
  aws_iam_role: C("identity_and_access_management", "security", "IAM roles"),
  aws_iam_policy: C("identity_and_access_management", "security", "IAM policies"),
  aws_iam_user: C("identity_and_access_management", "security", "IAM users"),
  aws_iam_group: C("identity_and_access_management", "security", "IAM groups"),
  aws_security_group: C("vpc", "networking", "Security groups"),
  aws_kms_key: C("key_management_service", "security", "KMS keys"),
  aws_cloudwatch_log_group: C("cloudwatch", "management", "CloudWatch log groups"),
  aws_cloudwatch_metric_alarm: C("cloudwatch", "management", "CloudWatch alarms"),
  aws_config_config_rule: C("config", "management", "AWS Config rules"),
  aws_ssm_parameter: C("systems_manager", "management", "SSM parameters"),
  aws_key_pair: C("ec2", "compute", "EC2 key pairs"),
  aws_cloudtrail: C("cloudtrail", "management", "CloudTrail trails"),
};

/** CloudFormation / AWS Config resource type → canonical Terraform type. */
export const CFN_TO_TF: Record<string, string> = {
  "AWS::EC2::VPC": "aws_vpc",
  "AWS::EC2::Subnet": "aws_subnet",
  "AWS::EC2::RouteTable": "aws_route_table",
  "AWS::EC2::Route": "aws_route",
  "AWS::EC2::SubnetRouteTableAssociation": "aws_route_table_association",
  "AWS::EC2::InternetGateway": "aws_internet_gateway",
  "AWS::EC2::VPCGatewayAttachment": "aws_internet_gateway_attachment",
  "AWS::EC2::NatGateway": "aws_nat_gateway",
  "AWS::EC2::VPNGateway": "aws_vpn_gateway",
  "AWS::EC2::VPCEndpoint": "aws_vpc_endpoint",
  "AWS::EC2::VPCPeeringConnection": "aws_vpc_peering_connection",
  "AWS::EC2::TransitGateway": "aws_ec2_transit_gateway",
  "AWS::EC2::Instance": "aws_instance",
  "AWS::EC2::SecurityGroup": "aws_security_group",
  "AWS::EC2::KeyPair": "aws_key_pair",
  "AWS::Lambda::Function": "aws_lambda_function",
  "AWS::Serverless::Function": "aws_lambda_function",
  "AWS::Lambda::Permission": "aws_lambda_permission",
  "AWS::Lambda::EventSourceMapping": "aws_lambda_event_source_mapping",
  "AWS::ECS::Service": "aws_ecs_service",
  "AWS::ECS::Cluster": "aws_ecs_cluster",
  "AWS::ECR::Repository": "aws_ecr_repository",
  "AWS::AutoScaling::AutoScalingGroup": "aws_autoscaling_group",
  "AWS::ElasticBeanstalk::Environment": "aws_elastic_beanstalk_environment",
  "AWS::EKS::Cluster": "aws_eks_cluster",
  "AWS::S3::Bucket": "aws_s3_bucket",
  "AWS::EFS::FileSystem": "aws_efs_file_system",
  "AWS::DynamoDB::Table": "aws_dynamodb_table",
  "AWS::Serverless::SimpleTable": "aws_dynamodb_table",
  "AWS::RDS::DBInstance": "aws_db_instance",
  "AWS::RDS::DBCluster": "aws_rds_cluster",
  "AWS::RDS::DBSubnetGroup": "aws_db_subnet_group",
  "AWS::ElastiCache::CacheCluster": "aws_elasticache_cluster",
  "AWS::ElastiCache::ReplicationGroup": "aws_elasticache_replication_group",
  "AWS::Redshift::Cluster": "aws_redshift_cluster",
  "AWS::DocDB::DBCluster": "aws_docdb_cluster",
  "AWS::ElasticLoadBalancingV2::LoadBalancer": "aws_lb",
  "AWS::ElasticLoadBalancingV2::TargetGroup": "aws_lb_target_group",
  "AWS::ElasticLoadBalancingV2::Listener": "aws_lb_listener",
  "AWS::ElasticLoadBalancingV2::ListenerRule": "aws_lb_listener_rule",
  "AWS::ElasticLoadBalancing::LoadBalancer": "aws_elb",
  "AWS::CloudFront::Distribution": "aws_cloudfront_distribution",
  "AWS::Route53::HostedZone": "aws_route53_zone",
  "AWS::Route53::RecordSet": "aws_route53_record",
  "AWS::ApiGateway::RestApi": "aws_api_gateway_rest_api",
  "AWS::Serverless::Api": "aws_api_gateway_rest_api",
  "AWS::ApiGateway::Method": "aws_api_gateway_method",
  "AWS::ApiGatewayV2::Api": "aws_apigatewayv2_api",
  "AWS::Serverless::HttpApi": "aws_apigatewayv2_api",
  "AWS::ApiGatewayV2::Integration": "aws_apigatewayv2_integration",
  "AWS::SQS::Queue": "aws_sqs_queue",
  "AWS::SNS::Topic": "aws_sns_topic",
  "AWS::SNS::Subscription": "aws_sns_topic_subscription",
  "AWS::StepFunctions::StateMachine": "aws_sfn_state_machine",
  "AWS::Serverless::StateMachine": "aws_sfn_state_machine",
  "AWS::Events::EventBus": "aws_cloudwatch_event_bus",
  "AWS::Events::Rule": "aws_cloudwatch_event_rule",
  "AWS::AmazonMQ::Broker": "aws_mq_broker",
  "AWS::AppSync::GraphQLApi": "aws_appsync_graphql_api",
  "AWS::Transfer::Server": "aws_transfer_server",
  "AWS::Kinesis::Stream": "aws_kinesis_stream",
  "AWS::KinesisFirehose::DeliveryStream": "aws_kinesis_firehose_delivery_stream",
  "AWS::Cognito::UserPool": "aws_cognito_user_pool",
  "AWS::WAFv2::WebACL": "aws_wafv2_web_acl",
  "AWS::WAFv2::WebACLAssociation": "aws_wafv2_web_acl_association",
  "AWS::CertificateManager::Certificate": "aws_acm_certificate",
  "AWS::SecretsManager::Secret": "aws_secretsmanager_secret",
  "AWS::Glue::Job": "aws_glue_job",
  "AWS::Athena::WorkGroup": "aws_athena_workgroup",
  "AWS::DMS::ReplicationInstance": "aws_dms_replication_instance",
  "AWS::OpenSearchService::Domain": "aws_opensearch_domain",
  "AWS::Bedrock::Agent": "aws_bedrockagent_agent",
  "AWS::SageMaker::Endpoint": "aws_sagemaker_endpoint",
  "AWS::IAM::Role": "aws_iam_role",
  "AWS::IAM::Policy": "aws_iam_policy",
  "AWS::IAM::ManagedPolicy": "aws_iam_policy",
  "AWS::IAM::User": "aws_iam_user",
  "AWS::IAM::Group": "aws_iam_group",
  "AWS::KMS::Key": "aws_kms_key",
  "AWS::Logs::LogGroup": "aws_cloudwatch_log_group",
  "AWS::CloudWatch::Alarm": "aws_cloudwatch_metric_alarm",
  "AWS::Config::ConfigRule": "aws_config_config_rule",
  "AWS::SSM::Parameter": "aws_ssm_parameter",
  "AWS::CloudTrail::Trail": "aws_cloudtrail",
};
