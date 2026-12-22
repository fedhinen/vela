// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// AWS as a provider: AWS4 resource icons (resIcon) on the category colour.
import { DRAWIO_SHAPES, shapeForService } from "./shapes.ts";
import { stencilOf } from "./stencils.ts";

// AWS Architecture Icons category colours.
const FILL: Record<string, string> = {
  compute: "#ED7100", storage: "#7AA116", database: "#C925D1", networking: "#8C4FFF", security: "#DD344C",
  integration: "#E7157B", analytics: "#8C4FFF", ai: "#01A88D", management: "#E7157B", general: "#232F3E",
};

export const aws = {
  id: "aws" as const,
  resolve: (name: string | undefined) => shapeForService(name),
  drawable: (key: string | undefined) => !!stencilOf(key),
  iconStyle: (key: string, category?: string) =>
    `fillColor=${(category && FILL[category]) || FILL.general};strokeColor=#ffffff;shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.${stencilOf(key) ?? key};`,
  shapes: (): Record<string, readonly string[]> => DRAWIO_SHAPES,
};
