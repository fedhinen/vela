// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// AWS service display name → icon file of the official Architecture Icons
// set (service-icons.ts); shapes.ts maps the icon file to its AWS4 shape.
import { own } from "#domain/shared/own.ts";
import { SERVICE_ICONS, SHAPE_ICONS } from "./service-icons.ts";

/** A service name: a string or a per-language map (its en/pt/es/first value is used). */
export type ServiceName = string | Partial<Record<string, string>>;

export { SERVICE_ICONS, SHAPE_ICONS };

const bareName = (s: string): string => s.replace(/^(Amazon|AWS)\s+/i, "").toLowerCase();
const BARE = new Map();
for (const [svc, file] of Object.entries(SERVICE_ICONS)) if (!BARE.has(bareName(svc))) BARE.set(bareName(svc), file); // first wins

/** Service display name → icon file: an exact catalog hit, else an
 *  Amazon/AWS-prefix-insensitive one. */
export function iconForService(name: ServiceName | null | undefined): string | null {
  if (name && typeof name === "object") name = own(name, "en") || own(name, "pt") || own(name, "es") || Object.values(name)[0];
  if (!name || typeof name !== "string") return null;
  const exact = own(SERVICE_ICONS, name);
  if (exact) return exact;
  return BARE.get(bareName(name)) ?? null;
}
