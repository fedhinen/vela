// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The icon sets a service can be drawn from. Each provider turns a service name
// into a shape key, says whether draw.io can draw a key, and gives its style.
// Containers of AWS keep the AWS4 group styles (aws/groups.ts); the other
// providers' containers are plain rectangles in the vendor's colour.
import { aws } from "#domain/providers/aws/index.ts";
import { azure } from "#domain/providers/azure/index.ts";
import { gcp } from "#domain/providers/gcp/index.ts";
import { ibm } from "#domain/providers/ibm/index.ts";
import { k8s } from "#domain/providers/k8s/index.ts";

export const PROVIDER_IDS = ["aws", "azure", "gcp", "k8s", "ibm"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface Provider {
  id: ProviderId;
  resolve(name: string | undefined): string | undefined;
  drawable(key: string | undefined): boolean;
  iconStyle(key: string, category?: string): string;
  shapes(): Record<string, readonly string[]>;
}
const PROVIDERS: Record<ProviderId, Provider> = { aws, azure, gcp, k8s, ibm };

export const providerOf = (id: string | undefined): Provider => PROVIDERS[(id ?? "aws") as ProviderId] ?? aws;

/** The drawable shape key of a service: `shape` when given (and drawable), else the one its name resolves to. */
export function iconKey(provider: string | undefined, shape: string | undefined, service: string | undefined): string | undefined {
  const p = providerOf(provider);
  const key = shape || p.resolve(service);
  return p.drawable(key) ? key : undefined;
}

/** Containers of the other providers: stroke colour and whether the border is dashed. */
const GROUPS: Record<string, { stroke: string; dashed?: boolean }> = {
  "azure-cloud": { stroke: "#0078D4" },
  "azure-subscription": { stroke: "#0078D4" },
  "azure-resource-group": { stroke: "#0078D4", dashed: true },
  "azure-region": { stroke: "#5C2D91", dashed: true },
  "azure-vnet": { stroke: "#00BCF2" },
  "azure-subnet": { stroke: "#00BCF2", dashed: true },
  "gcp-cloud": { stroke: "#4285F4" },
  "gcp-project": { stroke: "#4285F4" },
  "gcp-region": { stroke: "#34A853", dashed: true },
  "gcp-zone": { stroke: "#FBBC04", dashed: true },
  "gcp-vpc": { stroke: "#4285F4", dashed: true },
  "k8s-cluster": { stroke: "#326CE5" },
  "k8s-namespace": { stroke: "#326CE5", dashed: true },
  "k8s-node": { stroke: "#5F6B7A" },
  "ibm-cloud": { stroke: "#1192E8" },
  "ibm-region": { stroke: "#1192E8", dashed: true },
  "ibm-zone": { stroke: "#1192E8", dashed: true },
  "ibm-vpc": { stroke: "#1192E8" },
  "ibm-subnet": { stroke: "#1192E8", dashed: true },
  "ibm-resource-group": { stroke: "#878D96", dashed: true },
};
export const PROVIDER_GROUP_VARIANTS = Object.keys(GROUPS) as readonly string[];

/** The draw.io style of a non-AWS container variant, or undefined for AWS ones. */
export function providerGroupStyle(variant: string | undefined): string | undefined {
  const g = variant ? GROUPS[variant] : undefined;
  if (!g) return undefined;
  return `rounded=1;arcSize=2;whiteSpace=wrap;html=1;fontSize=12;fontStyle=1;verticalAlign=top;align=left;spacingLeft=10;spacingTop=4;strokeColor=${g.stroke};fontColor=${g.stroke};fillColor=${g.stroke}0D;dashed=${g.dashed ? 1 : 0};container=1;pointerEvents=0;collapsible=0;recursiveResize=0;`;
}
