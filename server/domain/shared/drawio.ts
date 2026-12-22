// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The .drawio envelope (pages → models → cells) and the cell builders every
// generator shares. Pure string building; values are escaped here.
import { escapeXml, htmlValue } from "./xml.ts";

/** Author text that may be a per-language map: the map draws its first non-empty language (no language switch in draw.io). */
export const plainText = (t: unknown): string =>
  t == null ? "" : typeof t === "object" ? String(Object.values(t as Record<string, unknown>).find(v => v) ?? "") : String(t);

const r = (n: number): number => Math.round(n * 10) / 10;

/** One page's <mxGraphModel>: the two root cells, then `cells` (already-rendered mxCell strings). */
export function drawioModel(cells: readonly string[]): string {
  return `    <mxGraphModel dx="2400" dy="1400" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="2400" pageHeight="1400" math="0" shadow="0">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${cells.join("\n")}
      </root>
    </mxGraphModel>`;
}

/** A page of a .drawio file. */
export interface DrawioPage { name: string; model: string }

/** The <mxfile> holding one <diagram> per page. */
export function drawioFile(pages: readonly DrawioPage[]): string {
  const diagrams = pages.map((p, i) => `  <diagram name="${escapeXml(p.name)}" id="diagram-${i + 1}">
${p.model}
  </diagram>`);
  return `<mxfile host="aws-architecture-diagram-mcp">
${diagrams.join("\n")}
</mxfile>`;
}

/** A vertex. `value` is raw (already escaped) text — use `htmlValue` / `label` for author text. */
export function vertex(id: string, value: string, style: string, x: number, y: number, w: number, h: number, parent = "1"): string {
  return `        <mxCell id="${escapeXml(id)}" value="${value}" style="${style}" vertex="1" parent="${escapeXml(parent)}">
          <mxGeometry x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" as="geometry" />
        </mxCell>`;
}

export interface EdgeEnds {
  source?: string;
  target?: string;
  sourcePoint?: { x: number; y: number };
  targetPoint?: { x: number; y: number };
  points?: { x: number; y: number }[];
}

/** An edge between two cells (`source`/`target` ids) or two free points. */
export function edge(id: string, value: string, style: string, ends: EdgeEnds, parent = "1"): string {
  const st = ends.source !== undefined ? ` source="${escapeXml(ends.source)}"` : "";
  const tg = ends.target !== undefined ? ` target="${escapeXml(ends.target)}"` : "";
  const pt = (p: { x: number; y: number } | undefined, as: string) => (p ? `\n            <mxPoint x="${r(p.x)}" y="${r(p.y)}" as="${as}" />` : "");
  const pts = ends.points?.length ? `\n            <Array as="points">${ends.points.map(p => `<mxPoint x="${r(p.x)}" y="${r(p.y)}" />`).join("")}</Array>` : "";
  return `        <mxCell id="${escapeXml(id)}" value="${value}" style="${style}" edge="1" parent="${escapeXml(parent)}"${st}${tg}>
          <mxGeometry relative="1" as="geometry">${pt(ends.sourcePoint, "sourcePoint")}${pt(ends.targetPoint, "targetPoint")}${pts}
          </mxGeometry>
        </mxCell>`;
}

/** Author text as an html=1 value; an optional second line in italics. */
export function label(main: unknown, sub?: unknown): string {
  return htmlValue(main) + (sub ? `&lt;br&gt;&lt;i&gt;${htmlValue(sub)}&lt;/i&gt;` : "");
}

/** Height the title block takes (content below it is shifted by this). */
export const TITLE_H = 70;

/** Title (bold) + subtitle as one text cell at the top-left of the page. */
export function titleCell(title: unknown, subtitle?: unknown): string {
  const value = `&lt;b style=&quot;font-size:22px&quot;&gt;${htmlValue(title)}&lt;/b&gt;` + (subtitle ? `&lt;br&gt;${htmlValue(subtitle)}` : "");
  return vertex("title", value, "text;html=1;align=left;verticalAlign=top;whiteSpace=wrap;fontSize=14;fontFamily=Helvetica;", 20, 10, 900, TITLE_H - 20);
}
