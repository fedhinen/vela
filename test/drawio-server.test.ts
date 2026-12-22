// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Covers the SERVER-side .drawio generator (server/domain/architecture/drawio-xml.ts) used by the
// auto_generate_diagram / generate_diagram MCP tools — distinct from the
// browser exporter tested in drawio.test.ts.
import { describe, it, expect } from 'vitest';
import { generateDrawio, GROUP_STYLES, drawioFile, drawioModel } from '#domain/architecture/drawio-xml.ts';
import { computeLayout } from '#domain/architecture/layout.ts';
import { gridLayout } from '#domain/architecture/gridLayout.ts';
import { parseXml, findAll, drawioCells } from './support/xml';

const services = [
  { id: 'api', service: 'Amazon API Gateway', shape: 'api_gateway', category: 'networking', x: 200, y: 200 },
  { id: 'fn', service: 'AWS Lambda', shape: 'lambda', category: 'compute', x: 200, y: 400 },
];

describe('generateDrawio (server-side .drawio)', () => {
  it('produces a well-formed mxfile envelope', () => {
    const xml = generateDrawio('T', 's', services, [], [], {});
    expect(xml).toContain('<mxfile');
    expect(xml).toContain('mxGraphModel');
  });

  it('exposes all 12 shared group variants (not just the legacy 5)', () => {
    // The shared GROUP_VARIANTS table drives this now, so account/on-premises/etc. exist.
    for (const v of ['aws-cloud', 'region', 'vpc', 'public-subnet', 'private-subnet',
      'availability-zone', 'account', 'organization', 'auto-scaling-group', 'group',
      'corporate-data-center', 'on-premises']) {
      expect(GROUP_STYLES[v]).toBeTruthy();
    }
  });

  it('renders a non-legacy variant (account) with its official aws4 group icon', () => {
    const groups = [{ id: 'g', type: 'account', label: 'Prod', x: 100, y: 100, w: 800, h: 600 }];
    const xml = generateDrawio('T', 's', services, [], groups, {});
    expect(xml).toContain('grIcon=mxgraph.aws4.group_account');
    // must NOT silently fall back to the aws-cloud group icon
    expect(xml).not.toContain('group_aws_cloud;'); // account has its own icon
  });

  it('resolves variant aliases (az -> availability-zone)', () => {
    const groups = [{ id: 'g', type: 'az', label: 'AZ-a', x: 0, y: 0, w: 100, h: 100 }];
    const xml = generateDrawio('T', 's', services, [], groups, {});
    expect(xml).toContain('group_availability_zone');
  });

  it('styles typed connections distinctly (network/iam/event/data)', () => {
    const conns = [
      { id: 'e1', source: 'api', target: 'fn', type: 'iam' },
      { id: 'e2', source: 'api', target: 'fn', type: 'data' },
    ];
    const xml = generateDrawio('T', 's', services, conns, [], {});
    expect(xml).toContain('#DD344C');       // iam red
    expect(xml).toContain('dashPattern=6 4'); // iam dashed
    expect(xml).toContain('#3F8624');       // data green
  });

  it('leaves untyped connections on the neutral grey line', () => {
    const conns = [{ id: 'e1', source: 'api', target: 'fn' }];
    const xml = generateDrawio('T', 's', services, conns, [], {});
    expect(xml).toContain('strokeColor=#545B64');
  });

  it('places the Data Flow legend to the RIGHT of all content (no overlap)', () => {
    // A wide layout: two service boxes far to the right. The legend must start
    // past the rightmost content edge, not at the old fixed x=1780.
    const wide = [
      { id: 'a', service: 'A', shape: 'lambda', category: 'compute', x: 100, y: 200 },
      { id: 'b', service: 'B', shape: 'dynamodb', category: 'database', x: 3000, y: 200 },
    ];
    const steps = [{ number: 1, badgeX: 200, badgeY: 260, description: 'flow' }];
    const xml = generateDrawio('T', 's', wide, [{ id: 'e1', source: 'a', target: 'b', label: 'flow' }], [], { steps });
    // pull the legend-bg x coordinate out of the XML
    const m = xml.match(/id="legend-bg"[\s\S]*?<mxGeometry x="(\d+)"/);
    expect(m).toBeTruthy();
    const legendX = Number(m![1]);
    // rightmost content edge is b.x (3000) + icon width (48) = 3048
    expect(legendX).toBeGreaterThan(3048);
  });
});

describe('generateDrawio escapes user text', () => {
  it('keeps & < > " in titles and labels as valid XML that round-trips', () => {
    const nasty = 'R&D <api> "v2"';
    const svc = [{ ...services[0], service: nasty, label: nasty }, services[1]];
    const groups = [{ id: 'g', type: 'vpc', label: nasty, x: 0, y: 0, w: 100, h: 100 }];
    const conns = [{ id: 'e1', source: 'api', target: 'fn', label: nasty }];
    const xml = generateDrawio(nasty, nasty, svc, conns, groups, { steps: [{ number: 1, badgeX: 1, badgeY: 1, description: nasty }] });
    const cells = drawioCells(xml);
    const value = (id: string) => cells.find(c => c.attrs.id === id)!.attrs.value;
    // html=1 cells: one XML decode leaves HTML-escaped text, which draw.io shows as-is
    const html = 'R&amp;D &lt;api&gt; &quot;v2&quot;';
    expect(value('title-text')).toBe(html);
    expect(value('subtitle-text')).toBe(html);
    expect(value('g')).toBe(html);
    expect(value('e1')).toBe(html);
    expect(value('legend-text-1')).toBe(html);
    expect(value('svc-api')).toContain(html);
    expect(findAll(parseXml(xml), 'diagram')).toHaveLength(1);
  });
});

describe('drawioFile', () => {
  it('puts one <diagram> per page, each with its own model', () => {
    const cell = (id: string) => `<mxCell id="${id}" value="" vertex="1" parent="1"><mxGeometry as="geometry" /></mxCell>`;
    const xml = drawioFile([{ name: 'Arch & co', model: drawioModel([cell('a')]) }, { name: 'Sequence', model: drawioModel([cell('b')]) }]);
    const pages = findAll(parseXml(xml), 'diagram');
    expect(pages.map(p => p.attrs.name)).toEqual(['Arch & co', 'Sequence']);
    expect(pages.map(p => findAll(p, 'mxCell').length)).toEqual([3, 3]);
  });
});

describe('computeLayout (shared ELK compound engine)', () => {
  const svc = [
    { id: 'api', service: 'API GW', shape: 'api_gateway', category: 'networking', subnet: 'public' },
    { id: 'fn', service: 'Lambda', shape: 'lambda', category: 'compute', subnet: 'private' },
    { id: 'db', service: 'DynamoDB', shape: 'dynamodb', category: 'database', subnet: 'private' },
  ];
  const conns = [{ id: 'e1', source: 'api', target: 'fn' }, { id: 'e2', source: 'fn', target: 'db' }];

  it('derives the classic AWS Cloud → VPC → subnet tree from `subnet` (back-compat)', async () => {
    const l = await computeLayout({ services: svc, connections: conns });
    const types = l.groups.map((g: any) => g.type);
    expect(types).toContain('aws-cloud');
    expect(types).toContain('vpc');
    expect(types).toContain('public-subnet');
    expect(types).toContain('private-subnet');
    expect(l.services.every((s: any) => Number.isFinite(s.x) && Number.isFinite(s.y))).toBe(true);
  });

  it('honours arbitrary explicit group nesting (org → account → vpc → az)', async () => {
    const groups = [
      { id: 'org', label: 'Org', variant: 'organization' },
      { id: 'acct', label: 'Acct', parent: 'org', variant: 'account' },
      { id: 'vpc', label: 'VPC', parent: 'acct', variant: 'vpc' },
      { id: 'az', label: 'AZ-a', parent: 'vpc', variant: 'availability-zone' },
    ];
    const services = [
      { id: 'fn', service: 'Lambda', shape: 'lambda', category: 'compute', parentId: 'az' },
      { id: 'db', service: 'DynamoDB', shape: 'dynamodb', category: 'database', parentId: 'az' },
    ];
    const l = await computeLayout({ services, connections: [{ id: 'e1', source: 'fn', target: 'db' }], groups });
    const by: any = Object.fromEntries(l.groups.map((g: any) => [g.id, g]));
    expect(l.groups).toHaveLength(4);
    // each child rectangle sits inside its parent's rectangle
    const inside = (c: any, p: any) => c.x >= p.x - 2 && c.y >= p.y - 2 && c.x + c.w <= p.x + p.w + 2 && c.y + c.h <= p.y + p.h + 2;
    expect(inside(by.acct, by.org)).toBe(true);
    expect(inside(by.vpc, by.acct)).toBe(true);
    expect(inside(by.az, by.vpc)).toBe(true);
  });
});

describe('nesting and routes in the .drawio', () => {
  it('nests a service and a sub-group in their container with relative coordinates', () => {
    const groups = [
      { id: 'vpc', type: 'vpc', label: 'VPC', x: 100, y: 100, w: 600, h: 400 },
      { id: 'sub', type: 'private-subnet', label: 'Private', x: 150, y: 180, w: 300, h: 200, parentId: 'vpc' },
    ];
    const svc = [{ id: 'fn', service: 'AWS Lambda', shape: 'lambda', category: 'compute', x: 200, y: 250, parentId: 'sub' }];
    const cells = drawioCells(generateDrawio('T', 's', svc, [], groups, {}));
    const by = (id: string) => cells.find(c => c.attrs.id === id)!;
    expect(by('sub').attrs.parent).toBe('vpc');
    expect(by('svc-fn').attrs.parent).toBe('sub');
    const geo = findAll(parseXml(generateDrawio('T', 's', svc, [], groups, {})), 'mxCell').find(c => c.attrs.id === 'svc-fn')!.children![0] as any;
    expect([geo.attrs.x, geo.attrs.y]).toEqual(['50', '70']);
  });

  it('draws connections before the containers so they pass under the icons', () => {
    const xml = generateDrawio('T', 's', services, [{ id: 'e1', source: 'api', target: 'fn' }], [{ id: 'g', type: 'vpc', label: 'V', x: 0, y: 0, w: 10, h: 10 }], {});
    expect(xml.indexOf('id="e1"')).toBeLessThan(xml.indexOf('id="g"'));
    expect(xml.indexOf('id="e1"')).toBeLessThan(xml.indexOf('id="svc-api"'));
  });
});

describe('computeLayout flow mode', () => {
  it('routes edges with ELK bend points and places users/externals in the graph, outside containers', async () => {
    const svc = [
      { id: 'users', service: 'Users', shape: 'users', category: 'general' },
      { id: 'api', service: 'API GW', shape: 'api_gateway', category: 'networking', subnet: 'public' as const },
      { id: 'fn', service: 'Lambda', shape: 'lambda', category: 'compute', subnet: 'private' as const },
      { id: 'db', service: 'DynamoDB', shape: 'dynamodb', category: 'database', subnet: 'private' as const },
      { id: 'pay', service: 'Pay', shape: 'x', category: 'general', external: true, isApi: true },
    ];
    const conns = [{ id: 'e0', source: 'users', target: 'api' }, { id: 'e1', source: 'api', target: 'fn' }, { id: 'e2', source: 'fn', target: 'pay' }, { id: 'e3', source: 'api', target: 'db' }];
    const l = await computeLayout({ services: svc, connections: conns });
    const by = Object.fromEntries(l.services.map(s => [s.id, s]));
    expect(by.users.parentId).toBeUndefined();
    expect(by.pay.parentId).toBeUndefined();
    expect(by.fn.parentId).toBe('priv-sub');
    // LR: the chain advances left → right
    expect(by.users.x).toBeLessThan(by.api.x);
    expect(by.fn.x).toBeLessThan(by.pay.x);
    // a fan-out bends; every route is orthogonal (consecutive points share x or y)
    const routed = l.connections.filter(c => c.points?.length);
    expect(routed.length).toBeGreaterThan(0);
    for (const c of routed) for (let i = 1; i < c.points!.length; i++) {
      const a = c.points![i - 1], b = c.points![i];
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
  });
});

describe('gridLayout (inventory)', () => {
  const overlap = (a: any, b: any) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('packs 100 services of one container into a landscape-ish grid without overlaps', () => {
    const ids = Array.from({ length: 100 }, (_, i) => `s${i}`);
    const g = gridLayout(ids, [{ id: 'vpc', label: 'VPC' }], Object.fromEntries(ids.map(id => [id, 'vpc'])));
    const box = g.groups.get('vpc')!;
    expect(box.w / box.h).toBeGreaterThan(0.7);
    expect(box.w / box.h).toBeLessThan(3);
    const icons = ids.map(id => ({ ...g.services.get(id)!, w: 48, h: 48 }));
    for (const ic of icons) expect(ic.x >= box.x && ic.y >= box.y && ic.x + 48 <= box.x + box.w && ic.y + 48 <= box.y + box.h).toBe(true);
    for (let i = 0; i < icons.length; i++) for (let j = i + 1; j < icons.length; j++) expect(overlap(icons[i], icons[j])).toBe(false);
  });

  it('keeps sub-containers inside their parent, side by side, and grows wide not tall', () => {
    const groups = [{ id: 'region', label: 'us-east-1' }, ...[1, 2, 3, 4, 5, 6].map(i => ({ id: `g${i}`, label: `G${i}`, parent: 'region' }))];
    const membership: Record<string, string> = {};
    const ids: string[] = [];
    groups.slice(1).forEach((gr, k) => { for (let i = 0; i < 5 + k * 6; i++) { ids.push(`${gr.id}-${i}`); membership[`${gr.id}-${i}`] = gr.id; } });
    const g = gridLayout(ids, groups, membership);
    const r = g.groups.get('region')!;
    const kids = groups.slice(1).map(x => g.groups.get(x.id)!);
    for (const k of kids) expect(k.x >= r.x && k.y >= r.y && k.x + k.w <= r.x + r.w && k.y + k.h <= r.y + r.h).toBe(true);
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) expect(overlap(kids[i], kids[j])).toBe(false);
    expect(r.w).toBeGreaterThan(r.h);
    // parents come before children (draw.io nesting order)
    expect([...g.groups.keys()][0]).toBe('region');
  });
});
