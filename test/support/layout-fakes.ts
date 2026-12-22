// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// In-memory fakes of the core's layout ports, for application tests: they
// record every call and answer deterministically.
import type { LayeredGraph, LayeredLayout, LayoutGraph, LayoutGraphNode } from '#domain/layout/layout-graph.ts';
import type { LayeredLayoutEngine, LayoutEngine } from '#domain/layout/ports.ts';

export function fakeLayoutEngine({ gap = 20, pad = 10, reject = false } = {}) {
  const graphs: LayoutGraph[] = [];
  const place = (n: LayoutGraphNode, horizontal: boolean): LayoutGraphNode => {
    if (!n.children?.length) return { ...n, width: n.width ?? 10, height: n.height ?? 10 };
    let cursor = pad, cross = 0;
    const children = n.children.map((c) => {
      const p = place(c, horizontal);
      const out = horizontal ? { ...p, x: cursor, y: pad } : { ...p, x: pad, y: cursor };
      cursor += (horizontal ? p.width! : p.height!) + gap;
      cross = Math.max(cross, horizontal ? p.height! : p.width!);
      return out;
    });
    const main = cursor - gap + pad, side = cross + pad * 2;
    return { ...n, children, width: horizontal ? main : side, height: horizontal ? side : main };
  };
  const engine: LayoutEngine = {
    layout(graph) {
      graphs.push(graph);
      if (reject) return Promise.reject(new Error('fake engine refused'));
      const horizontal = graph.layoutOptions?.['elk.direction'] === 'RIGHT';
      const root = place(graph, horizontal);
      return Promise.resolve({ ...root, x: 0, y: 0, edges: (graph.edges || []).map((e) => ({ ...e })) });
    },
  };
  return { engine, graphs };
}

/** A LayeredLayoutEngine laying the nodes out in input order — a row (LR) or a
 *  column (TB) with a 40px gap; positions are CENTERS, like dagre's. */
export function fakeLayeredEngine() {
  const graphs: LayeredGraph[] = [];
  const engine: LayeredLayoutEngine = {
    layout(g): LayeredLayout {
      graphs.push(g);
      const lr = g.options.rankdir === 'LR';
      const nodes: LayeredLayout['nodes'] = {};
      let cursor = g.options.marginx, w = 0, h = 0;
      for (const n of g.nodes) {
        const box = lr
          ? { x: cursor + n.width / 2, y: g.options.marginy + n.height / 2, width: n.width, height: n.height }
          : { x: g.options.marginx + n.width / 2, y: cursor + n.height / 2, width: n.width, height: n.height };
        nodes[n.id] = box;
        cursor += (lr ? n.width : n.height) + 40;
        w = Math.max(w, box.x + n.width / 2); h = Math.max(h, box.y + n.height / 2);
      }
      const edges = g.edges.map((e) => {
        const a = nodes[e.source], b = nodes[e.target];
        return a && b ? { points: [{ x: a.x, y: a.y }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: b.x, y: b.y }], ...(e.label?.width ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : {}) } : undefined;
      });
      return { width: w + g.options.marginx, height: h + g.options.marginy, nodes, edges };
    },
  };
  return { engine, graphs };
}
