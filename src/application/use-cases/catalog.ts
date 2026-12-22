// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Reference data an agent can browse: the draw.io shape names of a provider.
import { providerOf } from "#domain/providers/index.ts";

export function createCatalog() {
  return {
    /** The shape names of `provider` (aws by default), all categories or one (undefined when the category is unknown). */
    shapes(category?: string, provider?: string): Record<string, readonly string[] | undefined> {
      const all = providerOf(provider).shapes();
      return category ? { [category]: all[category] } : { ...all };
    },
  };
}
export type Catalog = ReturnType<typeof createCatalog>;
