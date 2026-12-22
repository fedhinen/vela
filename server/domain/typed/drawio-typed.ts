// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Typed diagrams → .drawio: validate a document with its kind's spec (the core's
// typed registry), then dispatch to that kind's generator.
import { validateTypedDiagram } from "@aws-sample-live-diagram/core/typed";
import type { TypedDocByKind } from "@aws-sample-live-diagram/core/typed";
import { drawioFile, drawioModel, plainText, titleCell, TITLE_H } from "#domain/shared/drawio.ts";
import type { TypedCells } from "./style.ts";
import { treeCells } from "./drawio-tree.ts";
import { layersCells } from "./drawio-layers.ts";
import { ganttCells } from "./drawio-gantt.ts";
import { timelineCells } from "./drawio-timeline.ts";
import { kanbanCells } from "./drawio-kanban.ts";
import { journeyCells } from "./drawio-journey.ts";
import { swimlaneCells } from "./drawio-swimlane.ts";
import { erCells } from "./drawio-er.ts";
import { classCells } from "./drawio-class.ts";

type Generators = { [K in keyof TypedDocByKind]?: TypedCells<TypedDocByKind[K]> };
const GENERATORS: Generators = {
  tree: treeCells,
  layers: layersCells,
  gantt: ganttCells,
  timeline: timelineCells,
  kanban: kanbanCells,
  journey: journeyCells,
  swimlane: swimlaneCells,
  er: erCells,
  class: classCells,
};

/** The typed kinds that render to .drawio. */
export const DRAWIO_TYPED_KINDS = Object.keys(GENERATORS) as (keyof TypedDocByKind)[];

export type TypedDrawioResult = { ok: true; xml: string } | { ok: false; errors: string[] };

export function generateTypedDrawio(doc: unknown): TypedDrawioResult {
  const kind = (doc as { kind?: unknown } | null)?.kind;
  const gen = typeof kind === "string" ? (GENERATORS as Record<string, TypedCells<unknown> | undefined>)[kind] : undefined;
  if (!gen) return { ok: false, errors: [`kind: expected one of ${DRAWIO_TYPED_KINDS.join(", ")} (got ${JSON.stringify(kind)})`] };
  const v = validateTypedDiagram(doc);
  if (!v.valid) return { ok: false, errors: v.errors };
  const d = doc as { title?: unknown; subtitle?: unknown };
  const model = drawioModel([titleCell(d.title, d.subtitle), ...gen(doc, TITLE_H)]);
  return { ok: true, xml: drawioFile([{ name: plainText(d.title) || String(kind), model }]) };
}
