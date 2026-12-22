// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// AWS4 official group styles, generated from the shared GROUP_VARIANTS table
// (providers/aws/groups.ts), the 12 AWS container types.
/** Author text: a string or a per-language map (the drawio path interpolates it as-is). */
type LangText = string | Partial<Record<string, string>>;
import { escapeXml, htmlValue } from "#domain/shared/xml.ts";
import { drawioFile, drawioModel, plainText } from "#domain/shared/drawio.ts";
import { stencilOf } from "#domain/providers/aws/stencils.ts";
import { GROUP_VARIANTS as CORE_GROUP_VARIANTS, resolveVariant as coreResolveVariant, variantKey as coreVariantKey } from "#domain/providers/aws/groups.ts";

/** One container type of the shared GROUP_VARIANTS table. */
export interface GroupVariantDef { stroke: string; icon: string; grIcon: string; dashed?: boolean }
const GROUP_VARIANTS: Record<string, GroupVariantDef> = CORE_GROUP_VARIANTS;
const resolveVariant: (v: string | undefined) => GroupVariantDef = coreResolveVariant;
const variantKey: (v: string | undefined) => string = coreVariantKey;

/** A positioned service: the top-left of its 48×48 icon, absolute coordinates. */
export interface DrawioService {
  id: string;
  service: string;
  shape?: string;
  category?: string;
  label?: string;
  /** A group id: the icon is drawn inside that container (moves with it in draw.io). */
  parentId?: string;
  /** Third-party actor: internet (isApi) or application icon instead of an AWS shape. */
  external?: boolean;
  isApi?: boolean;
  x: number;
  y: number;
}
/** An edge with optional explicit exit/entry ratios and absolute waypoints. */
export interface DrawioConnection {
  id: string;
  source: string;
  target: string;
  label?: string;
  type?: string;
  dashed?: boolean;
  exitX?: number;
  exitY?: number;
  entryX?: number;
  entryY?: number;
  points?: DrawioPoint[];
}
/** A container rectangle (absolute coordinates); `parentId` nests it in another. */
export interface DrawioGroup {
  id: string;
  type?: string;
  /** Interpolated as-is (a per-language map is not resolved on this path). */
  label?: LangText;
  x: number;
  y: number;
  w: number;
  h: number;
  parentId?: string;
}
export interface DrawioPoint { x: number; y: number }
export interface DrawioExternal { id: string; label?: string; x: number; y: number; isApi?: boolean }
export interface DrawioStepBadge { number: number; description: string; badgeX?: number; badgeY?: number }
export interface DrawioOptions {
  users?: DrawioPoint | null;
  externals?: DrawioExternal[];
  steps?: DrawioStepBadge[];
}
interface CategoryColors { fill: string; tint: string; stroke: string }
interface ConnTypeStyle { stroke: string; dashPattern?: string }

const GROUP_POINTS = "points=[[0,0],[0.25,0],[0.5,0],[0.75,0],[1,0],[1,0.25],[1,0.5],[1,0.75],[1,1],[0.75,1],[0.5,1],[0.25,1],[0,1],[0,0.75],[0,0.5],[0,0.25]]";

// Build the drawio style string for a group variant from its shared definition.
function groupStyle(v: GroupVariantDef): string {
  const stroke = v.stroke;
  const dashed = v.dashed ? 1 : 0;
  return `${GROUP_POINTS};outlineConnect=0;gradientColor=none;html=1;whiteSpace=wrap;fontSize=12;fontStyle=0;shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.${v.grIcon};strokeColor=${stroke};fillColor=light-dark(${stroke}0D,${stroke}0D);fillStyle=auto;verticalAlign=top;align=left;spacingLeft=30;fontColor=${stroke};dashed=${dashed};container=1;pointerEvents=0;collapsible=0;recursiveResize=0`;
}

const GROUP_STYLES: Record<string, string> = Object.fromEntries(
  Object.entries(GROUP_VARIANTS).map(([key, v]) => [key, groupStyle(v)])
);

// Category fill colors and tint backgrounds
const CATEGORIES: Record<string, CategoryColors> = {
  compute:     { fill: "#ED7100", tint: "#FFF2E8", stroke: "#ED7100" },
  storage:     { fill: "#7AA116", tint: "#F2F7E9", stroke: "#7AA116" },
  database:    { fill: "#C925D1", tint: "#F5E6F7", stroke: "#C925D1" },
  networking:  { fill: "#8C4FFF", tint: "#EDE7F6", stroke: "#8C4FFF" },
  security:    { fill: "#DD344C", tint: "#FDEAEC", stroke: "#DD344C" },
  integration: { fill: "#E7157B", tint: "#FCE4EC", stroke: "#E7157B" },
  analytics:   { fill: "#8C4FFF", tint: "#EDE7F6", stroke: "#8C4FFF" },
  ai:          { fill: "#01A88D", tint: "#E0F2F1", stroke: "#01A88D" },
  management:  { fill: "#E7157B", tint: "#FCE4EC", stroke: "#E7157B" },
  general:     { fill: "#232F3E", tint: "#F2F3F3", stroke: "#232F3E" },
};

const EDGE_STYLE = `edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeWidth=1.5;fontFamily=Helvetica;`;

// Typed-connection palette: network/iam/event/data edges styled distinctly.
const CONN_TYPES: Record<string, ConnTypeStyle & { legend: string }> = {
  network: { stroke: "#4a90d9", legend: "Network / traffic / DNS" },
  iam:     { stroke: "#DD344C", dashPattern: "6 4", legend: "IAM / protection (WAF)" },
  event:   { stroke: "#E7157B", dashPattern: "2 4", legend: "Event / invocation" },
  data:    { stroke: "#3F8624", legend: "Data" },
};

const ICON = 48;

// A bare 48×48 icon with its name below on a white band (AWS diagram style: no
// card, no shadow), so connections passing underneath never hide the name.
function serviceCell(s: DrawioService, parent: string, x: number, y: number): string {
  const cat = (s.category !== undefined && CATEGORIES[s.category]) || CATEGORIES.general;
  const val = s.label ? `${htmlValue(s.service)}&lt;div&gt;&lt;i&gt;${htmlValue(s.label)}&lt;/i&gt;&lt;/div&gt;` : htmlValue(s.service);
  const shape = s.external
    ? `fillColor=${s.isApi ? "#8C4FFF" : "#E7157B"};strokeColor=none;shape=${s.isApi ? "mxgraph.aws4.internet" : "mxgraph.aws4.generic_application"};`
    : `fillColor=${cat.fill};strokeColor=#ffffff;shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.${escapeXml(stencilOf(s.shape) ?? s.shape)};`;
  return `        <mxCell id="${escapeXml(`svc-${s.id}`)}" style="sketch=0;outlineConnect=0;fontColor=#232F3E;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=11;fontStyle=0;aspect=fixed;labelBackgroundColor=#FFFFFF;fontFamily=Helvetica;${shape}" value="${val}" vertex="1" parent="${escapeXml(parent)}">
          <mxGeometry x="${x}" y="${y}" width="${ICON}" height="${ICON}" as="geometry" />
        </mxCell>`;
}

// An edge between two icons. `type` (network/iam/event/data) drives colour +
// dash. Waypoints (absolute) come from the layout's route; exit/entry ratios
// only when the caller pins them (manual generate_diagram).
function edgeCell(c: DrawioConnection, cellId: (id: string) => string = id => `svc-${id}`): string {
  const t: ConnTypeStyle | undefined = c.type !== undefined ? CONN_TYPES[c.type] : undefined;
  const stroke = t ? t.stroke : "#545B64";
  // Explicit `dashed` flag wins; otherwise the type may carry its own dash pattern.
  const dashStr = c.dashed
    ? `dashed=1;strokeColor=${stroke};`
    : t?.dashPattern
      ? `dashed=1;dashPattern=${t.dashPattern};strokeColor=${stroke};`
      : `strokeColor=${stroke};`;
  const pinned = [c.exitX, c.exitY, c.entryX, c.entryY].some(v => v !== undefined)
    ? `exitX=${c.exitX ?? 1};exitY=${c.exitY ?? 0.5};exitDx=0;exitDy=0;entryX=${c.entryX ?? 0};entryY=${c.entryY ?? 0.5};entryDx=0;entryDy=0;`
    : "";
  const labelAttr = c.label ? ` value="${htmlValue(c.label)}"` : "";
  const pts = c.points?.length ? `\n            <Array as="points">${c.points.map(p => `<mxPoint x="${p.x}" y="${p.y}" />`).join("")}</Array>\n          ` : "";
  return `        <mxCell id="${escapeXml(c.id)}"${labelAttr} style="${EDGE_STYLE}${dashStr}${pinned}labelBackgroundColor=#FFFFFF;" edge="1" parent="1" source="${escapeXml(cellId(c.source))}" target="${escapeXml(cellId(c.target))}">
          <mxGeometry relative="1" as="geometry">${pts}</mxGeometry>
        </mxCell>`;
}

function groupCell(id: string, type: string | undefined, label: LangText | undefined, x: number, y: number, w: number, h: number, parent: string): string {
  // Resolve aliases (az → availability-zone, etc.) and fall back to the generic
  // 'group' style for anything unknown — never silently mislabel as aws-cloud.
  const style = GROUP_STYLES[variantKey(type)] || groupStyle(resolveVariant(type));
  return `        <mxCell id="${escapeXml(id)}" value="${htmlValue(plainText(label))}" style="${style}" vertex="1" parent="${escapeXml(parent)}">
          <mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry" />
        </mxCell>`;
}

export function generateDrawio(title: string, subtitle: string, services: readonly DrawioService[], connections: readonly DrawioConnection[], groups: readonly DrawioGroup[], options: DrawioOptions = {}): string {
  return drawioFile([{ name: "Page-1", model: architectureModel(title, subtitle, services, connections, groups, options) }]);
}

/** The architecture page's <mxGraphModel> (to combine with other pages). */
export function architectureModel(title: string, subtitle: string, services: readonly DrawioService[], connections: readonly DrawioConnection[], groups: readonly DrawioGroup[], options: DrawioOptions = {}): string {
  const { users, externals, steps } = options;
  const cells: string[] = [];

  // Title block
  cells.push(`        <mxCell id="title-group" connectable="0" style="group;fontFamily=Helvetica;" value="" vertex="1" parent="1">
          <mxGeometry height="83" width="1400" x="50" y="30" as="geometry" />
        </mxCell>
        <mxCell id="title-text" style="text;html=1;resizable=1;points=[];autosize=1;align=left;verticalAlign=top;spacingTop=-4;fontSize=30;fontStyle=1;fontFamily=Helvetica;" value="${htmlValue(title)}" vertex="1" parent="title-group">
          <mxGeometry height="42" width="900" as="geometry" />
        </mxCell>
        <mxCell id="subtitle-text" style="text;html=1;resizable=0;points=[];autosize=1;align=left;verticalAlign=top;spacingTop=-4;fontSize=16;fontFamily=Helvetica;" value="${htmlValue(subtitle)}" vertex="1" parent="title-group">
          <mxGeometry height="25" width="800" x="5" y="40" as="geometry" />
        </mxCell>
        <mxCell id="title-separator" style="line;strokeWidth=2;html=1;fontSize=14;strokeColor=#FF9900;fontFamily=Helvetica;" value="" vertex="1" parent="title-group">
          <mxGeometry height="10" width="1390" x="5" y="70" as="geometry" />
        </mxCell>`);

  // Users / externals given by hand (generate_diagram's options).
  if (users) {
    cells.push(usersCell(users.x, users.y));
  }
  if (externals && externals.length > 0) {
    cells.push(externalsCell(externals));
  }

  // Edges first: draw.io paints in document order, so lines pass under the
  // containers' contents (icons and their names).
  // An end may be a container (a line to "the 40 Lambdas of this subnet").
  const groupIds = new Set(groups.map(g => g.id));
  for (const c of connections) cells.push(edgeCell(c, id => (groupIds.has(id) ? id : `svc-${id}`)));

  // Containers, outermost first, nested in their parent with relative coordinates
  // so moving a container in draw.io moves what it holds.
  const groupById = new Map(groups.map(g => [g.id, g]));
  const depth = (g: DrawioGroup): number => {
    let d = 0;
    for (let p = g.parentId; p && groupById.has(p) && d <= groups.length; p = groupById.get(p)!.parentId) d++;
    return d;
  };
  const nested = (parentId: string | undefined, x: number, y: number) => {
    const p = parentId !== undefined ? groupById.get(parentId) : undefined;
    return p ? { parent: p.id, x: x - p.x, y: y - p.y } : { parent: "1", x, y };
  };
  for (const g of [...groups].sort((a, b) => depth(a) - depth(b))) {
    const at = nested(g.parentId !== g.id ? g.parentId : undefined, g.x, g.y);
    cells.push(groupCell(g.id, g.type, g.label, at.x, at.y, g.w, g.h, at.parent));
  }
  for (const s of services) {
    const at = nested(s.parentId, s.x, s.y);
    cells.push(serviceCell(s, at.parent, at.x, at.y));
  }

  // Legend of the connection types in use, right of everything.
  const used = Object.keys(CONN_TYPES).filter(t => connections.some(c => c.type === t));
  if (used.length) {
    const right = Math.max(0, ...groups.map(g => g.x + g.w), ...services.map(s => s.x + ICON));
    cells.push(typeLegend(used, right + 60, 130));
  }

  // Step badges on diagram
  if (steps && steps.length > 0) {
    for (const s of steps) {
      if (s.badgeX !== undefined) {
        cells.push(stepBadge(s.number, s.badgeX, s.badgeY));
      }
    }
    // Legend panel — placed to the RIGHT of all content (dynamic), so it never
    // overlaps the diagram regardless of how wide the layout grows.
    let maxX = 0, minY = Infinity;
    for (const g of groups) { maxX = Math.max(maxX, g.x + g.w); minY = Math.min(minY, g.y); }
    for (const s of services) { maxX = Math.max(maxX, s.x + ICON); minY = Math.min(minY, s.y); }
    if (users) { maxX = Math.max(maxX, users.x + 107); minY = Math.min(minY, users.y); }
    for (const e of (externals || [])) { maxX = Math.max(maxX, e.x + 130); minY = Math.min(minY, e.y); }
    const panelX = (maxX > 0 ? maxX : 1740) + 60;      // 60px gutter after the content
    const panelY = Number.isFinite(minY) ? Math.max(minY, 130) : 130;
    cells.push(legendPanel(steps, panelX, panelY));
  }

  return drawioModel(cells);
}



export { GROUP_STYLES, CATEGORIES, EDGE_STYLE };
export { drawioFile, drawioModel };
export type { DrawioPage } from "#domain/shared/drawio.ts";

// Users container (left side)
function usersCell(x: number, y: number): string {
  return `        <mxCell id="users-container" style="fillColor=#f5f5f5;strokeColor=light-dark(#666666,#D4D4D4);rounded=1;whiteSpace=wrap;html=1;verticalAlign=top;fontStyle=1;fontSize=12;fontColor=#333333;fontFamily=Helvetica;container=1;collapsible=0;shadow=1;strokeWidth=2;" value="Users" vertex="1" parent="1">
          <mxGeometry x="${x}" y="${y}" width="107" height="98" as="geometry" />
        </mxCell>
        <mxCell id="users-icon" style="sketch=0;points=[[0,0,0],[0.25,0,0],[0.5,0,0],[0.75,0,0],[1,0,0],[0,1,0],[0.25,1,0],[0.5,1,0],[0.75,1,0],[1,1,0],[0,0.25,0],[0,0.5,0],[0,0.75,0],[1,0.25,0],[1,0.5,0],[1,0.75,0]];outlineConnect=0;fontColor=#232F3E;fillColor=#232F3D;strokeColor=#ffffff;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=12;fontStyle=0;aspect=fixed;shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.users;fontFamily=Helvetica;" value="" vertex="1" parent="users-container">
          <mxGeometry x="30" y="28" width="48" height="48" as="geometry" />
        </mxCell>`;
}

// External integrations container
function externalsCell(externals: readonly DrawioExternal[]): string {
  const startY = externals[0].y - 30;
  const h = externals.length * 90 + 40;
  const x = externals[0].x - 10;
  let cells = `        <mxCell id="ext-container" style="fillColor=#f5f5f5;strokeColor=light-dark(#666666,#D4D4D4);rounded=1;whiteSpace=wrap;html=1;verticalAlign=top;fontStyle=1;fontSize=11;fontColor=#333333;fontFamily=Helvetica;container=1;collapsible=0;shadow=1;strokeWidth=2;" value="External Integrations" vertex="1" parent="1">
          <mxGeometry x="${x}" y="${startY}" width="130" height="${h}" as="geometry" />
        </mxCell>`;
  for (const ext of externals) {
    const relY = ext.y - startY;
    const iconShape = ext.isApi ? "mxgraph.aws4.internet" : "mxgraph.aws4.generic_application";
    const fill = ext.isApi ? "#8C4FFF" : "#E7157B";
    cells += `\n        <mxCell id="${escapeXml(`svc-${ext.id}`)}" style="sketch=0;outlineConnect=0;fontColor=#16191F;gradientColor=none;fillColor=${fill};strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=9;fontStyle=0;aspect=fixed;shape=${iconShape};fontFamily=Helvetica;" value="${htmlValue(ext.label)}" vertex="1" parent="ext-container">
          <mxGeometry x="41" y="${relY}" width="48" height="48" as="geometry" />
        </mxCell>`;
  }
  return cells;
}

// Step badge (small teal circle with number)
function stepBadge(number: number, x: number, y: number | undefined): string {
  return `        <mxCell id="step-${number}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#007CBD;strokeColor=default;fontColor=#FFFFFF;fontStyle=1;fontSize=16;fontFamily=Helvetica;shadow=1;glass=0;strokeWidth=2;align=center;verticalAlign=middle;" value="${number}" vertex="1" parent="1">
          <mxGeometry x="${x}" y="${y}" width="28" height="28" as="geometry" />
        </mxCell>`;
}

// Connection-type legend: a sample line and its meaning per type in use.
function typeLegend(types: readonly string[], x: number, y: number): string {
  const rows = types.map((t, i) => {
    const st = CONN_TYPES[t];
    const dash = st.dashPattern ? `dashed=1;dashPattern=${st.dashPattern};` : "";
    const ry = y + 44 + i * 26;
    return `        <mxCell id="type-legend-line-${t}" style="endArrow=classic;html=1;strokeWidth=1.5;strokeColor=${st.stroke};${dash}" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="${x + 16}" y="${ry}" as="sourcePoint" /><mxPoint x="${x + 66}" y="${ry}" as="targetPoint" /></mxGeometry>
        </mxCell>
        <mxCell id="type-legend-text-${t}" style="text;html=1;align=left;verticalAlign=middle;fontSize=12;fontFamily=Helvetica;fontColor=#232F3E;" value="${htmlValue(st.legend)}" vertex="1" parent="1">
          <mxGeometry x="${x + 76}" y="${ry - 10}" width="190" height="20" as="geometry" />
        </mxCell>`;
  });
  return `        <mxCell id="type-legend" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#BBBBBB;align=left;verticalAlign=top;spacingLeft=12;spacingTop=6;fontStyle=1;fontSize=13;fontFamily=Helvetica;fontColor=#232F3E;" value="Connections" vertex="1" parent="1">
          <mxGeometry x="${x}" y="${y}" width="280" height="${36 + types.length * 26}" as="geometry" />
        </mxCell>
${rows.join("\n")}`;
}

// Legend panel (right sidebar). panelX/panelY are computed by the caller from the
// real diagram bounds so the panel sits to the right of all content (never on top).
function legendPanel(steps: readonly DrawioStepBadge[], panelX = 1780, panelY = 130): string {
  const panelH = steps.length * 60 + 40;
  let cells = `        <mxCell id="legend-bg" style="verticalLabelPosition=bottom;verticalAlign=top;html=1;shape=mxgraph.basic.rect;fillColor2=none;strokeWidth=1;size=20;indent=5;fillColor=light-dark(#EDF3FF,#305363);strokeColor=#6c8ebf;rounded=1;" value="" vertex="1" parent="1">
          <mxGeometry x="${panelX}" y="${panelY}" width="550" height="${panelH}" as="geometry" />
        </mxCell>
        <mxCell id="legend-title" style="text;html=1;fontSize=16;fontStyle=1;fontFamily=Helvetica;fontColor=#232F3E;align=left;" value="Data Flow" vertex="1" parent="1">
          <mxGeometry x="${panelX + 20}" y="${panelY + 10}" width="200" height="25" as="geometry" />
        </mxCell>`;

  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const entryY = panelY + 45 + i * 55;
    cells += `\n        <mxCell id="legend-badge-${s.number}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#007CBD;strokeColor=default;fontColor=#FFFFFF;fontStyle=1;fontSize=14;fontFamily=Helvetica;shadow=1;glass=0;strokeWidth=2;" value="${s.number}" vertex="1" parent="1">
          <mxGeometry x="${panelX + 20}" y="${entryY}" width="32" height="32" as="geometry" />
        </mxCell>
        <mxCell id="legend-text-${s.number}" style="text;html=1;fontSize=12;fontFamily=Helvetica;fontColor=#232F3E;align=left;verticalAlign=middle;whiteSpace=wrap;" value="${htmlValue(s.description)}" vertex="1" parent="1">
          <mxGeometry x="${panelX + 62}" y="${entryY}" width="468" height="32" as="geometry" />
        </mxCell>`;
  }
  return cells;
}
