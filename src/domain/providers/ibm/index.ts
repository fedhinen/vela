// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// IBM Cloud: the "IBM Cloud" sidebar library of draw.io (mxgraph.ibm_cloud
// stencils). A shape key is the stencil name (ibm-cloud--virtual-server-vpc);
// the entry's title resolves to it (Virtual Server, Key Protect, …).
import { CATALOG } from "./catalog.generated.ts";
import { STENCILS } from "./stencils.generated.ts";
import { resolveKey, snakeName } from "#domain/providers/resolve.ts";

const PREFIX = /^(ibm\s+cloud\s+|ibm\s+)?/;
const FILL = new Map<string, string>();
const ALIASES: Record<string, string> = {};
const BY_PALETTE: Record<string, string[]> = {};
for (const [palette, entries] of Object.entries(CATALOG)) {
  for (const [title, key, fill] of entries) {
    if (!STENCILS.has(key)) continue;
    ALIASES[snakeName(title, PREFIX)] ??= key;
    if (FILL.has(key)) continue;
    FILL.set(key, fill ?? "#0F62FE");
    (BY_PALETTE[palette] ??= []).push(key);
  }
}
Object.assign(ALIASES, { iks: "ibm-cloud--kubernetes-service", vsi: "ibm-cloud--virtual-server-vpc", cos: "object-storage", cloud_object_storage: "object-storage" });

export const ibm = {
  id: "ibm" as const,
  resolve: (name: string | undefined) => resolveKey(name, STENCILS, ALIASES, PREFIX),
  drawable: (key: string | undefined) => !!key && STENCILS.has(key),
  iconStyle: (key: string) => `fillColor=${FILL.get(key) ?? "#0F62FE"};strokeColor=none;aspect=fixed;dashed=0;shape=mxgraph.ibm_cloud.${key};`,
  shapes: (): Record<string, readonly string[]> => BY_PALETTE,
};
