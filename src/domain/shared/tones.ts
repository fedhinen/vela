// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The diagram palette: the typed diagrams' tones. Deep AWS-console hues,
// readable as strokes on both light and dark canvases.
import { own } from "./own.ts";

/** A diagram-palette tone. */
export type DiagramTone = "accent" | "info" | "success" | "warn" | "danger" | "neutral" | "purple" | "teal" | "pink";

export const DIAGRAM_TONES: Record<DiagramTone, string> = {
  accent: "#FF9900", info: "#2f6fed", success: "#1a7f37", warn: "#b7791f", danger: "#d13212", neutral: "#5f6b7a",
  purple: "#8c4fff", teal: "#11a5c3", pink: "#dd344c",
};

// A diagram tone name (or a raw #hex) → color; falls back to `fallback`.
export const diagramToneColor = (tone?: string | null, fallback: string = DIAGRAM_TONES.info): string =>
  (tone && (own(DIAGRAM_TONES, tone) || (/^#[0-9a-f]{3,8}$/i.test(tone) ? tone : null))) || fallback;
