// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
import { describe, it, expect } from 'vitest';
import { elkLayout } from '#domain/layout/engines/index.ts';
import { resolveVariant, variantKey, GROUP_VARIANTS } from '#domain/providers/aws/groups.ts';

type GroupSpec = { id: string; label: string; variant?: string; parent?: string };

const node = (id: string) => ({ id, type: 'aws', position: { x: 0, y: 0 }, data: {} }) as any;

describe('groupVariants registry', () => {
  it('resolves known variants and falls back for unknown', () => {
    expect(resolveVariant('vpc').grIcon).toBe('group_vpc2');
    expect(resolveVariant('account').icon).toBe('AWS-Account_32.png');
    expect(variantKey('totally-unknown')).toBe('group'); // default
  });

  it('accepts legacy aliases', () => {
    expect(variantKey('pub-sub')).toBe('public-subnet');
    expect(variantKey('priv-sub')).toBe('private-subnet');
    expect(variantKey('asg')).toBe('auto-scaling-group');
  });

  it('covers the four requested families', () => {
    for (const v of ['vpc', 'public-subnet', 'availability-zone', 'account', 'auto-scaling-group', 'corporate-data-center']) {
      expect(GROUP_VARIANTS[v], `missing variant ${v}`).toBeDefined();
    }
  });
});

describe('elkLayout — data-driven groups', () => {
  it('renders a group node only when it has members', async () => {
    const groups: GroupSpec[] = [{ id: 'vpc', label: 'VPC', variant: 'vpc' }];
    const { nodes: out } = await elkLayout([node('a')], [], { a: 'vpc' }, { direction: 'TB', groups: groups });
    const grp = out.find(n => n.type === 'group');
    expect(grp?.id).toBe('vpc');
    expect(grp?.data.variant).toBe('vpc');
  });

  it('supports MULTIPLE VPCs side by side', async () => {
    const groups: GroupSpec[] = [
      { id: 'vpcA', label: 'VPC A', variant: 'vpc' },
      { id: 'vpcB', label: 'VPC B', variant: 'vpc' },
    ];
    const { nodes: out } = await elkLayout([node('a'), node('b')], [], { a: 'vpcA', b: 'vpcB' }, { direction: 'TB', groups: groups });
    const grpIds = out.filter(n => n.type === 'group').map(n => n.id).sort();
    expect(grpIds).toEqual(['vpcA', 'vpcB']);
  });

  it('supports arbitrary-depth nesting (account → region → vpc → subnet → az)', async () => {
    const groups: GroupSpec[] = [
      { id: 'acct', label: 'Prod Account', variant: 'account' },
      { id: 'rgn', label: 'us-east-1', parent: 'acct', variant: 'region' },
      { id: 'vpc', label: 'VPC', parent: 'rgn', variant: 'vpc' },
      { id: 'sub', label: 'Private Subnet', parent: 'vpc', variant: 'private-subnet' },
      { id: 'az', label: 'us-east-1a', parent: 'sub', variant: 'availability-zone' },
    ];
    const { nodes: out } = await elkLayout([node('fn')], [], { fn: 'az' }, { direction: 'TB', groups: groups });
    const grpIds = out.filter(n => n.type === 'group').map(n => n.id);
    // all 5 ancestors render (each contains the chain down to the node)
    expect(grpIds).toHaveLength(5);
    // outermost (account) is emitted before innermost (az) so inner draws on top
    expect(grpIds.indexOf('acct')).toBeLessThan(grpIds.indexOf('az'));
  });

  it('tolerates a parent reference to a missing group (no crash, no cycle)', async () => {
    const groups: GroupSpec[] = [{ id: 'vpc', label: 'VPC', parent: 'ghost', variant: 'vpc' }];
    const { nodes: out } = await elkLayout([node('a')], [], { a: 'vpc' }, { direction: 'TB', groups: groups });
    expect(out.find(n => n.type === 'group')?.id).toBe('vpc');
  });

  it('back-compat: no groups passed → no group overlays, services still positioned', async () => {
    const { nodes: out } = await elkLayout([node('a'), node('b')], [{ id: 'e', source: 'a', target: 'b' } as any], {}, { direction: 'TB', groups: [] });
    expect(out.filter(n => n.type === 'group')).toHaveLength(0);
    expect(out.filter(n => n.type === 'aws')).toHaveLength(2);
  });
});
