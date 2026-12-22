// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Lay a diagram out: plan the compound graph (compound.ts) and run it through
// the LayoutEngine port. engines/index.ts wires ELK; a test can wire a fake.
import { planCompoundLayout } from "./compound.ts";
import type { ElkLayoutResult, LayoutOptions } from "./compound.ts";
import type { LayoutEdge, LayoutNode } from "./geometry.ts";
import type { Membership } from "./membership.ts";
import type { LayoutEngine } from "./ports.ts";

/** The compound layout bound to its engine. */
export interface CompoundLayout {
  /** Compound layout through `engine`: nodes + absolute edge paths. Rejects when the engine does. */
  elkLayout<N extends LayoutNode>(serviceNodes: readonly N[], edges: readonly LayoutEdge[], membership: Readonly<Membership>, opts?: LayoutOptions): Promise<ElkLayoutResult<N>>;
}

export function createCompoundLayout({ engine }: { engine: LayoutEngine }): CompoundLayout {
  function elkLayout<N extends LayoutNode>(serviceNodes: readonly N[], edges: readonly LayoutEdge[], membership: Readonly<Membership>, opts: LayoutOptions = {}): Promise<ElkLayoutResult<N>> {
    // Planned synchronously and handed to the engine as-is: a throw while
    // planning is a synchronous throw.
    const plan = planCompoundLayout(serviceNodes, edges, membership, opts);
    return engine.layout(plan.graph).then(plan.read);
  }
  return { elkLayout };
}
