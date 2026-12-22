// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Own-property lookups. A plain-object table indexed by an author- or
// host-supplied key would otherwise answer "__proto__", "constructor",
// "toString", "hasOwnProperty", "valueOf" with Object.prototype's members.
// Tables are read through own(); maps BUILT from author ids are dict()s (no
// prototype, so such an id is an ordinary key). The import-free layouts
// (flowLayout, sequenceLayout) carry their own copy.
const has = Object.prototype.hasOwnProperty;

/** `table[key]` when it is an own property, else undefined. */
export function own<V>(table: Readonly<Partial<Record<string, V>>> | null | undefined, key: unknown): V | undefined {
  if (table == null) return undefined;
  const k = String(key);
  return has.call(table, k) ? table[k] : undefined;
}

/** An empty prototype-free map. */
export const dict = <V>(): Record<string, V> => Object.create(null) as Record<string, V>;

