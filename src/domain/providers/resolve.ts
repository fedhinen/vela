// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Service name → catalog key, shared by the non-AWS providers: vendor prefixes
// dropped, snake_cased, then an alias, the key itself, its plural/singular or
// a `cloud_` prefix.

/** `Azure Function Apps` → `function_apps` (vendor words given in `prefixes`). */
export function snakeName(name: string, prefixes: RegExp): string {
  return name.toLowerCase().replace(prefixes, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function resolveKey(name: string | undefined, keys: ReadonlySet<string>, aliases: Readonly<Record<string, string>>, prefixes: RegExp): string | undefined {
  if (!name) return undefined;
  const raw = name.toLowerCase();
  if (keys.has(raw)) return raw;
  const n = snakeName(name, prefixes);
  const hit = [aliases[n], n, `${n}s`, n.replace(/s$/, ""), `cloud_${n}`].find(k => k && keys.has(k));
  return hit;
}
