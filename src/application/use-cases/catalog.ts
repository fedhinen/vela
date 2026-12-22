// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Reference data an agent can browse: the draw.io shape names.
import { DRAWIO_SHAPES } from "#domain/providers/aws/shapes.ts";

export function createCatalog() {
  return {
    /** The shape names, all categories or one (undefined when the category is unknown). */
    shapes(category?: string): Record<string, readonly string[] | undefined> {
      return category ? { [category]: DRAWIO_SHAPES[category] } : { ...DRAWIO_SHAPES };
    },
  };
}
export type Catalog = ReturnType<typeof createCatalog>;
