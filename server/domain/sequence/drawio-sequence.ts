// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// UML sequence → .drawio. Every coordinate comes from the shared layout
// (layoutSequence); this module only turns its geometry into mxCells. The
// player-only narration (desc, code, proof, tone, badge) has no draw.io form.
import { layoutSequence, sequenceHeadBoxW } from "@aws-sample-live-diagram/core";
import type { SeqLayoutEvent, SeqLayoutFragment, SeqLayoutGroup, SeqLayoutParticipant, SeqLayoutText } from "@aws-sample-live-diagram/core";
import { htmlValue } from "#domain/shared/xml.ts";
import { drawioFile, drawioModel, edge, label, titleCell, TITLE_H, vertex } from "#domain/shared/drawio.ts";

/** What this generator reads: the standalone sequence input or an architecture sequence tab. */
export interface SequenceDrawioInput {
  title?: SeqLayoutText;
  subtitle?: SeqLayoutText;
  participants: SeqLayoutParticipant[];
  events: (SeqLayoutEvent & { label?: SeqLayoutText })[];
  fragments?: (SeqLayoutFragment & { kind: string; label?: SeqLayoutText })[];
  groups?: SeqLayoutGroup[];
  autoActivate?: boolean;
}

// A per-language map draws its first language (no language switch here).
const txt = (t: SeqLayoutText | null | undefined): string => (t == null ? "" : typeof t === "string" ? t : String(Object.values(t).find(v => v) ?? ""));

const FONT = "html=1;whiteSpace=wrap;fontFamily=Helvetica;fontSize=12;";
const MSG = "html=1;verticalAlign=bottom;fontFamily=Helvetica;fontSize=11;endSize=8;strokeColor=#232F3E;";
const ARROW = { ah: "endArrow=block;endFill=1;", ao: "endArrow=open;endFill=0;", aor: "dashed=1;endArrow=open;endFill=0;" } as const;

/** The cells of a sequence, shifted down by `dy` (room for a title). */
export function sequenceCells(seq: SequenceDrawioInput, dy = 0): string[] {
  const L = layoutSequence(seq);
  const y = (v: number) => v + dy;
  const cells: string[] = [];

  // participant groups, behind everything
  (seq.groups || []).forEach((_, gi) => {
    const g = L.groupBoxes[gi];
    if (!g) return;
    cells.push(vertex(`grp-${gi}`, label(g.label), `${FONT}rounded=1;arcSize=4;dashed=1;fillColor=none;strokeColor=${g.color};verticalAlign=top;align=left;spacingLeft=8;fontStyle=1;`, g.x, y(4), g.w, L.H - 8));
  });
  // combined fragments + their dividers
  L.frames.forEach((f, fi) => {
    const fr = f.fr as NonNullable<SequenceDrawioInput["fragments"]>[number];
    const w = f.xmax - f.xmin;
    cells.push(vertex(`frag-${fi}`, label(fr.kind), `${FONT}shape=umlFrame;pointerEvents=0;width=60;height=20;fillColor=none;strokeColor=${f.color};fontStyle=1;`, f.xmin, y(f.y1), w, f.y2 - f.y1));
    if (fr.label) cells.push(vertex(`frag-${fi}-guard`, label(`[${txt(fr.label)}]`), `${FONT}text;align=left;verticalAlign=middle;fontStyle=2;`, f.xmin + 66, y(f.y1), Math.max(60, w - 70), 20));
    f.dividers.forEach((d, di) => {
      const dyv = y(L.rowY(d.at) - L.ROW / 2);
      cells.push(vertex(`frag-${fi}-div-${di}`, label(d.label ? `[${d.label}]` : ""), `${FONT}line;dashed=1;strokeColor=${f.color};align=left;verticalAlign=top;spacingLeft=6;fontStyle=2;labelPosition=center;verticalLabelPosition=bottom;`, f.xmin, dyv, w, 10));
    });
  });
  // lifelines (an actor keeps the umlLifeline body with a stick-figure head)
  L.P.forEach((p, i) => {
    const w = p.actor ? 40 : sequenceHeadBoxW(p);
    const top = L.headTopOf(i);
    const head = (p.stereotype && !p.actor ? `${htmlValue(`«${txt(p.stereotype)}»`)}&lt;br&gt;` : "") + label(txt(p.label), txt(p.sub));
    const style = `${FONT}shape=umlLifeline;perimeter=lifelinePerimeter;container=0;collapsible=0;recursiveResize=0;outlineConnect=0;size=${L.HEAD_H};` + (p.actor ? "participant=umlActor;verticalLabelPosition=bottom;labelPosition=center;verticalAlign=top;" : "fillColor=#FFFFFF;strokeColor=#232F3E;");
    cells.push(vertex(`p-${p.id}`, head, style, L.cx(i) - w / 2, y(top), w, L.lifeBotOf(i) - top));
    if (L.pEndStep[i] >= 0) cells.push(vertex(`p-${p.id}-destroy`, "", "shape=umlDestroy;strokeWidth=2;strokeColor=#232F3E;", L.cx(i) - 10, y(L.lifeBotOf(i)) - 10, 20, 20));
  });
  // activation bars
  L.acts.forEach((a, ai) => {
    const top = L.rowY(a.from) - 4, bot = L.rowY(a.to) + 10;
    cells.push(vertex(`act-${ai}`, "", "html=1;points=[];perimeter=orthogonalPerimeter;fillColor=#FFFFFF;strokeColor=#232F3E;", L.cx(a.p) - 5, y(top), 10, bot - top));
  });
  // messages and notes
  L.evGeom.forEach((g, n) => {
    const e = L.EV[n];
    const id = `ev-${e.id ?? n}`;
    const text = label(e.label ?? "");
    const style = MSG + ARROW[g.marker];
    if (g.shape === "note") cells.push(vertex(id, text, `${FONT}shape=note;size=10;fillColor=#FFF8DC;strokeColor=#B7791F;`, g.x1, y(g.y - 18), g.x2 - g.x1, 36));
    else if (g.shape === "arrow") cells.push(edge(id, text, style, { sourcePoint: { x: g.x1, y: y(g.y) }, targetPoint: { x: g.x2, y: y(g.y) } }));
    else if (g.shape === "self") {
      const x = g.x + 5, top = y(g.y - 10), bot = y(g.y + 12);
      cells.push(edge(id, text, style + "align=left;spacingLeft=4;", { sourcePoint: { x, y: top }, targetPoint: { x, y: bot }, points: [{ x: x + 40, y: top }, { x: x + 40, y: bot }] }));
    } else if (g.shape === "boundary") {
      cells.push(vertex(`${id}-dot`, "", "ellipse;fillColor=#232F3E;strokeColor=#232F3E;", g.dotx - 5, y(g.y) - 5, 10, 10));
      cells.push(edge(id, text, style, { sourcePoint: { x: g.x1, y: y(g.y) }, targetPoint: { x: g.x2, y: y(g.y) } }));
    }
  });
  return cells;
}

export function generateSequenceDrawio(seq: SequenceDrawioInput): string {
  const cells = [titleCell(txt(seq.title), txt(seq.subtitle)), ...sequenceCells(seq, TITLE_H)];
  return drawioFile([{ name: txt(seq.title) || "Sequence", model: drawioModel(cells) }]);
}
