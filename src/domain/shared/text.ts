// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Text measuring and the categorical palette the typed diagrams lay out with —
// shared by the React views and the server's .drawio generators (pure, no DOM).

// Rough text width in px for layout (no DOM measuring — deterministic).
export const textW = (s: unknown, size = 12): number => String(s || '').length * size * 0.56

// Wrap text into lines that fit `maxW` px at `size`.
export function wrapText(s: unknown, maxW: number, size = 12): string[] {
  const words = String(s || '').split(/\s+/).filter(Boolean)
  const lines: string[] = []; let line = ''
  for (const w of words) {
    const t = line ? `${line} ${w}` : w
    if (textW(t, size) > maxW && line) { lines.push(line); line = w } else line = t
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

// Categorical palette for series/lanes/columns (index → color).
export const PALETTE = ['#2f6fed', '#ff9900', '#1a7f37', '#8c4fff', '#11a5c3', '#dd344c', '#b7791f', '#5f6b7a']
export const paletteColor = (i: number): string => PALETTE[i % PALETTE.length]
