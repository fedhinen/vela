// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// What the typed-diagram .drawio generators share: the light palette of the
// React views (the --dg-* tokens) and the generator signature.
export { diagramToneColor as toneColor, paletteColor, textW, wrapText } from "@aws-sample-live-diagram/core/typed";

export const INK = "#16191F", MUTED = "#5F6B7A", LINE = "#C8D1DB", PANEL = "#F6F8FA", GRID = "#E7ECF1", BG = "#FFFFFF", ACCENT = "#FF9900";
/** Base style of every text-bearing cell. */
export const TEXT = "html=1;whiteSpace=wrap;fontFamily=Helvetica;fontColor=#16191F;";

/** A typed generator: the document's cells, shifted down by `dy` (room for the title). */
export type TypedCells<D> = (doc: D, dy: number) => string[];
