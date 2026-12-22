// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// import_inventory: an account inventory .drawio straight from infrastructure files.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { text, tool, toolError } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

const top = (o: Record<string, number>, n = 8) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(", ");

export function inventoryTools(app: Application): ToolDef[] {
  return [
    tool("import_inventory",
      "Draw an AWS account inventory (.drawio, grid layout) straight from infrastructure files, with the relations between resources. Reads Terraform (.tf, `terraform show -json`, .tfstate), CloudFormation / SAM / CDK templates (JSON or YAML), AWS Config configuration items and AWS CLI describe/list output (EC2, ELBv2 + target health, Lambda, S3, Route 53 records, VPC/subnets/route tables…); directories are walked. Resources go into region → VPC → subnet (public when routed to an internet gateway) or a container per service; IAM, log groups, security groups and similar are counted. Relations: API Gateway/SQS/DynamoDB/S3/SNS/EventBridge → Lambda, WAF → protected resources, CloudFront → origins, Route 53 → targets, load balancer → targets (via target groups), NAT → IGW. Use auto_generate_diagram with layout 'grid' to re-render an edited inventoryPath JSON.",
      {
        paths: z.array(z.string()).min(1).describe("Files or directories to read (absolute, or relative to the server's working directory)."),
        outputPath: z.string().describe("Output .drawio file path"),
        title: z.string().optional(),
        subtitle: z.string().optional(),
        region: z.string().optional().describe("Region label of the region container (e.g. us-east-1)."),
        inventoryPath: z.string().optional().describe("Also write the intermediate inventory JSON (services, groups, connections) here, ready to edit and pass to auto_generate_diagram."),
      },
      async (args) => {
        let r;
        try { r = await app.inventory.importInventory(args); } catch (e) { return toolError(e); }
        const inv = r.inventory;
        const lines = [
          `Inventory saved: ${args.outputPath}`,
          `Files read: ${r.filesRead} (skipped ${r.filesSkipped}) · formats: ${top(inv.formats)}`,
          `Drawn: ${inv.services.length} resources in ${inv.groups.length} containers · ${inv.connections.length} relations`,
        ];
        if (Object.keys(inv.unresolved).length) lines.push(`Relations whose other end was not found: ${top(inv.unresolved)}`);
        if (Object.keys(inv.ignoredTypes).length) lines.push(`Not drawn (top types): ${top(inv.ignoredTypes)}`);
        return text(lines.join("\n"), r.written);
      }),
  ];
}
