// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The compound layout wired to ELK (elk.ts); the algorithm is compound.ts +
// engine.ts. dagre (dagre.ts) lays out the typed ER / class diagrams.
import { createCompoundLayout } from "#domain/layout/engine.ts";
import { elkLayoutEngine } from "./elk.ts";
import { dagreLayeredEngine } from "./dagre.ts";
import type { ElkLayoutResult, LayoutOptions } from "#domain/layout/compound.ts";
import type { LayoutEdge, LayoutNode } from "#domain/layout/geometry.ts";
import type { Membership } from "#domain/layout/membership.ts";

export { elkLayoutEngine, dagreLayeredEngine };

const production = createCompoundLayout({ engine: elkLayoutEngine });

/**
 * Async ELK compound layout. Returns { nodes, edgePaths }.
 * @param {object} opts
 *   direction   'LR' | 'TB'
 *   geometry    node/group size overrides (see DEFAULT_GEOMETRY)
 *   spacing     ELK spacing scale (default 1)
 *   reanchorEdges  apply the LCA edge re-anchor (elkjs ≈0.9); default false
 *   groupsInteractive  group nodes selectable/draggable; default false
 */
export function elkLayout<N extends LayoutNode>(serviceNodes: readonly N[], edges: readonly LayoutEdge[], membership: Readonly<Membership>, opts: LayoutOptions = {}): Promise<ElkLayoutResult<N>> {
  return production.elkLayout(serviceNodes, edges, membership, opts);
}
