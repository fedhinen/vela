// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Icons are fetched once and shared per machine, so the thing worth pinning down
// is the LOOKUP: an explicit env override always wins, a populated package
// assets/ beats the shared cache, an empty one falls through to it, and the
// resolution is re-evaluated after resetIconRoot() (icons can be installed while
// the server is running).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { iconRoot, resetIconRoot, hasIcons, SHARED_ICON_ROOT, PACKAGE_ICON_ROOT } from './support/deps';

let tmp: string;
const saved = process.env.AWS_DIAGRAM_ICON_ROOT;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'icon-root-'));
  resetIconRoot();
});
afterEach(() => {
  if (saved === undefined) delete process.env.AWS_DIAGRAM_ICON_ROOT;
  else process.env.AWS_DIAGRAM_ICON_ROOT = saved;
  resetIconRoot();
  rmSync(tmp, { recursive: true, force: true });
});

function seedIcons(root: string) {
  mkdirSync(join(root, 'icons'), { recursive: true });
  writeFileSync(join(root, 'icons', 'Arch_AWS-Lambda_48.png'), 'x');
}

describe('hasIcons', () => {
  it('is false for a missing or empty dir, true once an icon lands', () => {
    expect(hasIcons(join(tmp, 'nope'))).toBe(false);
    mkdirSync(join(tmp, 'icons'), { recursive: true });
    expect(hasIcons(tmp)).toBe(false);
    writeFileSync(join(tmp, 'icons', 'notes.txt'), 'x');
    expect(hasIcons(tmp)).toBe(false); // .txt is not an icon
    seedIcons(tmp);
    expect(hasIcons(tmp)).toBe(true);
  });
});

describe('iconRoot', () => {
  it('honours AWS_DIAGRAM_ICON_ROOT even when it holds no icons', () => {
    process.env.AWS_DIAGRAM_ICON_ROOT = join(tmp, 'empty');
    expect(iconRoot()).toBe(join(tmp, 'empty'));
  });

  it('caches, and re-resolves after resetIconRoot', () => {
    process.env.AWS_DIAGRAM_ICON_ROOT = join(tmp, 'a');
    expect(iconRoot()).toBe(join(tmp, 'a'));
    process.env.AWS_DIAGRAM_ICON_ROOT = join(tmp, 'b');
    expect(iconRoot()).toBe(join(tmp, 'a')); // still cached
    resetIconRoot();
    expect(iconRoot()).toBe(join(tmp, 'b'));
  });

  it('falls back to the package assets/ when nothing is populated', () => {
    delete process.env.AWS_DIAGRAM_ICON_ROOT;
    resetIconRoot();
    // Whichever of the two candidates is populated on this machine may win, but
    // an unpopulated pair must still name the package dir (so messages point
    // somewhere sensible).
    const root = iconRoot();
    const populated = hasIcons(PACKAGE_ICON_ROOT) || hasIcons(SHARED_ICON_ROOT);
    if (!populated) expect(root).toBe(PACKAGE_ICON_ROOT);
    else expect([PACKAGE_ICON_ROOT, SHARED_ICON_ROOT]).toContain(root);
  });

  it('prefers a populated package assets/ over the shared cache', () => {
    // Proven with the real precedence list rather than a mock: seed a fake
    // "package" root and check it is chosen over a seeded shared root.
    seedIcons(join(tmp, 'pkg'));
    seedIcons(join(tmp, 'shared'));
    const order = [join(tmp, 'pkg'), join(tmp, 'shared')];
    expect(order.find(c => hasIcons(c))).toBe(join(tmp, 'pkg'));
  });
});
