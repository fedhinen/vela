// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Golden snapshot of what a release produces WITHOUT any of the newer optional
// fields: every tool's input schema as the real MCP server (stdio) lists it, and
// the core's React components rendered server-side with fixed props.
// test/golden.test.ts re-runs this against the working tree.
//
//   node test/golden/golden.mjs <repoRoot> <out.json>
import { writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { pathToFileURL } from 'url';

/** { toolName: inputSchema } as tools/list announces them. */
export async function toolSchemas(root) {
  const { Client } = await import(pathToFileURL(join(root, 'node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js')).href);
  const { StdioClientTransport } = await import(pathToFileURL(join(root, 'node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js')).href);
  const client = new Client({ name: 'golden', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(root, 'mcp-server.js')], cwd: root, stderr: 'ignore' }));
  try {
    const { tools } = await client.listTools();
    return Object.fromEntries(tools.map(t => [t.name, t.inputSchema]));
  } finally {
    await client.close();
  }
}

export async function renderComponents(root) {
  // Runs under vitest (the core bundle imports CSS, which plain Node cannot load).
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const core = await import(/* @vite-ignore */ pathToFileURL(join(root, 'packages/diagram-core/dist/react.js')).href);
  const { ReactFlowProvider } = await import('@xyflow/react');
  const h = React.createElement;
  const flow = (el) => renderToStaticMarkup(h(ReactFlowProvider, null, el));
  const step = {
    eyebrow: '1 · Edge', title: 'Edge', body: 'Requests **arrive** at the `CDN`.', bullets: ['one', { strong: 'Lead', text: 'two' }],
    process: [{ label: 'A', text: 'first' }, { label: 'B', text: 'second', ok: true }], code: 'GET /', codeLabel: 'HTTP',
    sections: [{ title: 'Notes', body: 'Body', bullets: ['x'] }], chips: [{ label: 'ok', ok: true }, { label: 'warn', ok: 'warn' }],
  };
  return {
    zoomBar: flow(h(core.ZoomBar, { title: 'Title', subtitle: 'Sub', visible: true, hasWalk: true, languages: ['en', 'pt'], lang: 'en' })),
    zoomBarHidden: flow(h(core.ZoomBar, { title: 'Title', visible: false })),
    zoomBarNoWalk: flow(h(core.ZoomBar, { title: 'Title', visible: true, hasWalk: false })),
    stepCard: renderToStaticMarkup(h(core.StepCard, { steps: [step, { title: 'Two' }], activeStep: 0 })),
    stepCardFull: renderToStaticMarkup(h(core.StepCard, { steps: [{ ...step, cardSide: 'full' }], activeStep: 0, onToggleExpand: () => {} })),
    nodeModal: renderToStaticMarkup(h(core.NodeModal, { node: { id: 'db', label: 'DB', service: 'Amazon DynamoDB', category: 'database', role: 'Stores data', config: { iac: { billing: 'on-demand' }, pricing: { wcu: 100 } } }, onClose: () => {} })),
    caption: renderToStaticMarkup(h(core.DiagramCaption, { caption: { eyebrow: 'Ref', title: 'Caption', text: 'Text', meta: ['Version: v1', 'prod'] } })),
  };
}

// CLI: capture the tool schemas (components are captured by
// GOLDEN_CAPTURE=1 GOLDEN_ROOT=<root> npx vitest run test/golden.test.ts).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, outFile] = process.argv.slice(2);
  writeFileSync(outFile, JSON.stringify({ examples: { __tools: await toolSchemas(resolve(root)) } }, null, 2) + '\n');
  console.log(`wrote ${outFile}`);
}
