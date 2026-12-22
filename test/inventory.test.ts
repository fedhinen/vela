// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// import_inventory: every format of test/fixtures/inventory describes the same
// mini account, and must give the same containers and key relations.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, mkdtempSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { parseInventoryFile } from '#domain/providers/aws/inventory/parsers/index.ts';
import { parseHclBlocks } from '#domain/providers/aws/inventory/parsers/hcl.ts';
import { buildInventory } from '#domain/providers/aws/inventory/build.ts';
import type { Inventory } from '#domain/providers/aws/inventory/build.ts';
import { groupFanOuts, FAN_OUT, computeLayout } from '#domain/architecture/layout.ts';
import { gridLayout } from '#domain/architecture/gridLayout.ts';
import { generateDrawio } from '#domain/architecture/drawio-xml.ts';
import { drawioCells } from './support/xml';
import { app } from './support/app';

const DIR = join(__dirname, 'fixtures', 'inventory');
const load = (...files: string[]): Inventory => buildInventory(files.flatMap(f => parseInventoryFile(join(DIR, f), readFileSync(join(DIR, f), 'utf8'))?.resources ?? []), { region: 'us-east-1' });
const svc = (inv: Inventory, name: string) => inv.services.find(s => s.service === name)!;
const group = (inv: Inventory, id: string | undefined) => inv.groups.find(g => g.id === id)!;
const linked = (inv: Inventory, from: string, to: string) => inv.connections.some(c => c.source === svc(inv, from)?.id && c.target === svc(inv, to)?.id);

describe('parsers', () => {
  it('detects each format', () => {
    const fmt = (f: string) => parseInventoryFile(join(DIR, f), readFileSync(join(DIR, f), 'utf8'))?.format;
    expect(fmt('main.tf')).toBe('terraform-hcl');
    expect(fmt('show.json')).toBe('terraform-json');
    expect(fmt('template.yaml')).toBe('cloudformation');
    expect(fmt('config.json')).toBe('aws-config');
    expect(fmt('cli/instances.json')).toBe('aws-cli');
    expect(parseInventoryFile('package.json', '{"name":"x","dependencies":{}}')).toBeNull();
  });

  it('reads HCL blocks through heredocs, comments and braces inside strings', () => {
    const blocks = parseHclBlocks(readFileSync(join(DIR, 'main.tf'), 'utf8'));
    const res = blocks.filter(b => b.kind === 'resource');
    expect(res.map(b => b.labels.join('.'))).toContain('aws_instance.web');
    expect(res.map(b => b.labels.join('.'))).toContain('aws_iam_role.b');
    const web = res.find(b => b.labels[1] === 'web')!;
    expect(web.body.instance_type).toBe('"t3.small"');
    expect(web.body.subnet_id).toBe('aws_subnet.app.id');
    const fn = res.find(b => b.labels[1] === 'orders')!;
    expect((fn.body.vpc_config as any).subnet_ids).toBe('[aws_subnet.app.id]');
  });
});

// Terraform HCL, Terraform JSON (with a child module) and CloudFormation YAML carry everything.
describe.each([['terraform HCL', ['main.tf']], ['terraform show -json', ['show.json']], ['cloudformation YAML', ['template.yaml']]])('%s', (_, files) => {
  const inv = load(...files);
  it('nests subnets in the VPC, the Lambda and EC2 in their subnet, and finds the public subnet', () => {
    const vpc = inv.groups.find(g => g.variant === 'vpc')!;
    expect(vpc.label).toContain('shop-vpc');
    const app = group(inv, svc(inv, 'orders').parentId);
    expect(app.label).toContain('app-a');
    expect(app.variant).toBe('private-subnet');
    expect(app.parent).toBe(vpc.id);
    expect(svc(inv, 'web-1').parentId).toBe(app.id);
    expect(inv.groups.find(g => g.label.includes('public-a'))!.variant).toBe('public-subnet');
  });
  it('derives SQS → Lambda, API → Lambda, WAF → ALB and ALB → EC2', () => {
    expect(linked(inv, 'jobs', 'orders')).toBe(true);
    expect(linked(inv, 'shop-api', 'orders')).toBe(true);
    expect(linked(inv, 'edge-acl', 'front')).toBe(true);
    expect(linked(inv, 'front', 'web-1')).toBe(true);
  });
});

describe('AWS Config and AWS CLI', () => {
  it('Config: containment from relationships', () => {
    const inv = load('config.json');
    const sub = group(inv, svc(inv, 'web-1').parentId);
    expect(sub.label).toContain('app-a');
    expect(group(inv, sub.parent).variant).toBe('vpc');
  });
  it('CLI dumps: placement, public subnet and ALB → EC2 through target groups and target health', () => {
    const inv = load(...readdirSync(join(DIR, 'cli')).map(f => `cli/${f}`));
    expect(group(inv, svc(inv, 'web-1').parentId).label).toContain('app-a');
    expect(group(inv, svc(inv, 'orders').parentId).label).toContain('app-a');
    expect(inv.groups.find(g => g.label.includes('public-a'))!.variant).toBe('public-subnet');
    expect(linked(inv, 'front', 'web-1')).toBe(true);
  });
  it('the same resource from two formats is drawn once', () => {
    const inv = load('show.json', 'cli/instances.json');
    expect(inv.services.filter(s => s.service === 'web-1')).toHaveLength(1);
  });
});

describe('counted types', () => {
  it('folds IAM roles into one icon with the count', () => {
    const inv = load('main.tf');
    expect(inv.services.find(s => s.service === 'IAM roles')!.label).toBe('2');
  });
});

describe('grid lines', () => {
  const services = [{ id: 'api', service: 'API', shape: 'api_gateway' }, ...Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, service: `f${i}`, shape: 'lambda' }))];
  const membership: Record<string, string> = Object.fromEntries(services.slice(1).map(s => [s.id, 'lam']));
  const conns = services.slice(1).map((s, i) => ({ id: `c${i}`, source: 'api', target: s.id, type: 'event' }));

  it(`collapses a fan-out of ≥ ${FAN_OUT} into one line to the container`, () => {
    const out = groupFanOuts(conns, services, membership);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ source: 'api', target: 'lam', label: '10 × lambda' });
    expect(groupFanOuts(conns.slice(0, FAN_OUT - 1), services, membership)).toHaveLength(FAN_OUT - 1);
  });

  it('draws a line to a container by its group id, and a legend of the types used', () => {
    const groups = [{ id: 'lam', type: 'group', label: 'L', x: 300, y: 0, w: 200, h: 200 }];
    const svcs = [{ id: 'api', service: 'API', shape: 'api_gateway', x: 0, y: 0 }];
    const cells = drawioCells(generateDrawio('T', '', svcs, [{ id: 'x', source: 'api', target: 'lam', type: 'event' }], groups, {}));
    expect(cells.find(c => c.attrs.id === 'x')!.attrs.target).toBe('lam');
    expect(cells.some(c => c.attrs.id === 'type-legend-text-event')).toBe(true);
    expect(cells.some(c => c.attrs.id === 'type-legend-text-network')).toBe(false);
    const plain = drawioCells(generateDrawio('T', '', svcs, [], groups, {}));
    expect(plain.some(c => c.attrs.id === 'type-legend')).toBe(false);
  });

  it('routes grid lines through the gaps, never across an icon', async () => {
    const svcs = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, service: `s${i}`, shape: 'lambda', parentId: 'g' }));
    const r = await computeLayout({ services: svcs, connections: [{ id: 'e', source: 's0', target: 's8' }], groups: [{ id: 'g', label: 'G', variant: 'group' }], layout: 'grid' } as any);
    const e = r.connections.find(c => c.id === 'e')!;
    expect(e.points!.length).toBeGreaterThan(1);
    const pts = e.points!;
    for (let i = 1; i < pts.length; i++) for (const s of r.services) {
      const [a, b] = [pts[i - 1], pts[i]];
      const hit = Math.max(a.x, b.x) >= s.x && Math.min(a.x, b.x) <= s.x + 48 && Math.max(a.y, b.y) >= s.y && Math.min(a.y, b.y) <= s.y + 48;
      expect(hit, `segment ${i} crosses ${s.id}`).toBe(false);
    }
  });

  it('places connected containers next to each other', () => {
    const groups = ['a', 'b', 'c', 'd'].map(id => ({ id, label: id }));
    const ids = ['a1', 'b1', 'c1', 'd1'];
    const mem = Object.fromEntries(ids.map(i => [i, i[0]]));
    const g = gridLayout(ids, groups, mem, [{ source: 'a1', target: 'd1' }, { source: 'a1', target: 'd1' }]);
    const order = [...g.groups.keys()];
    expect(Math.abs(order.indexOf('a') - order.indexOf('d'))).toBe(1);
  });
});

describe('import_inventory use case', () => {
  it('walks a directory, writes the .drawio and the inventory JSON', async () => {
    const out = mkdtempSync(join(tmpdir(), 'inv-'));
    const r = await app.inventory.importInventory({ paths: [join(DIR, 'cli')], outputPath: join(out, 'inv.drawio'), inventoryPath: join(out, 'inv.json'), region: 'us-east-1' });
    expect(r.filesRead).toBe(7);
    expect(existsSync(join(out, 'inv.drawio'))).toBe(true);
    expect(JSON.parse(readFileSync(join(out, 'inv.json'), 'utf8')).services.length).toBe(r.inventory.services.length);
  });
  it('refuses a path with nothing to read', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'inv-empty-'));
    await expect(app.inventory.importInventory({ paths: [empty], outputPath: join(empty, 'x.drawio') })).rejects.toThrow(/No AWS resources/);
  });
});
