# Grouping patterns

Each pattern is the `groups` tree (`id`, `variant`, `parent`) and where the
services go (`parentId`). Ids are examples; variants are real. List groups and
services in reading order: that is the order they are drawn.

## Single VPC, three tier

No `groups` needed: set `subnet: "public" | "private"` per service; the AWS
Cloud → region → VPC → subnet tree is derived. Edge services (Route 53,
CloudFront, WAF, S3 for static) get no `subnet` and sit outside the VPC.

## HA multi-AZ

```
aws (aws-cloud) > region (region) > vpc (vpc)
  az-a (availability-zone) > pub-a (public-subnet), priv-a (private-subnet)
  az-b (availability-zone) > pub-b (public-subnet), priv-b (private-subnet)
```
- ALB / NAT per AZ in the public subnets; app tier and DB in the private ones.
- The load balancer spans AZs: put it in `vpc`, not in one AZ.
- Same services, same order, same labels in `az-a` and `az-b` (RDS `primary` /
  `standby`, connected by a `data` edge labelled `sync`).

## Disaster recovery (two regions)

```
aws (aws-cloud)
  primary (region, label "us-east-1 — active")  > vpc-p (vpc) > …
  dr      (region, label "us-west-2 — standby") > vpc-d (vpc) > …
```
- Global services (Route 53, CloudFront, IAM Identity Center) in `aws`, outside
  both regions.
- Mirror the region contents; replication edges typed `data` and labelled
  (`async replication`, `S3 CRR`, `Aurora global`).
- Pilot light / warm standby: label the DR copies (`scaled to 0`, `min 1`).

## Multi-account (landing zone)

```
org (organization)
  network (account) > inspection-vpc (vpc)
  prod    (account) > prod-vpc (vpc)
  shared  (account) > shared-vpc (vpc)
  security / log archive (account)   — optional
dc (corporate-data-center)           — on-prem, outside org
```
- Transit Gateway / Direct Connect in the network account itself, not in a
  VPC. Cross-account edges typed `network`; logs / audit typed `data`.

## Serverless

```
aws (aws-cloud)
  api     (group, label "API")        — API Gateway, Cognito, Lambda handlers
  async   (group, label "Async")      — SQS / EventBridge / Step Functions
  data    (group, label "Data")       — DynamoDB, S3
```
- No VPC unless a function really runs in one. Logical groups only when there
  are more than ~6 services; otherwise everything directly in `aws`.
- Triggers typed `event`, reads/writes typed `data`, auth typed `iam`.

## Multicloud

```
aws   (aws-cloud)   …
azure (azure-cloud) > azure-subscription / azure-resource-group …
gcp   (gcp-cloud)   > gcp-project …
ibm   (ibm-cloud)   > ibm-region > ibm-vpc > ibm-subnet …
dc    (corporate-data-center)       — if any
```
- One top-level container per cloud; nothing shared between them.
- Cross-cloud edges labelled with what travels (`order.placed`, `invoice`).

## Hybrid / on-prem

`dc` (`corporate-data-center` or `on-premises`) as a top-level sibling of
`aws`; the VPN / Direct Connect edge typed `network`, labelled with the link.

## Kubernetes

```
cluster (k8s-cluster) > ns-app (k8s-namespace), ns-data (k8s-namespace)
```
- `provider: "k8s"` on Ingress / Service / Deployment / StatefulSet / PVC.
- On EKS/AKS/GKE: the cluster container inside that cloud's container.

## A story (order of operations)

Architecture as above plus `sequence` on the same call: participants are the
same services (same wording), `events` in order, fragments for alt / loop.
