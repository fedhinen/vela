// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Headless Chromium for the HTML page tests. Playwright is not a dependency: it
// is resolved from the project OR the npx cache; tests skip when it is missing.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { pathToFileURL } from "node:url";

// The slice of the Playwright API used here (Playwright is not a dependency).
export interface Page {
  emulateMedia(o: { colorScheme: "dark" | "light" }): Promise<void>;
  goto(url: string, o: { waitUntil: "load" }): Promise<unknown>;
  evaluate<R, A = undefined>(fn: (arg: A) => R, arg?: A): Promise<R>;
  waitForSelector(sel: string, o: { timeout: number }): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  $(sel: string): Promise<{ screenshot(o: { path: string }): Promise<unknown> } | null>;
  addStyleTag(o: { content: string }): Promise<unknown>;
  addScriptTag(o: { content: string }): Promise<unknown>;
}
export interface Browser {
  newContext(o: { deviceScaleFactor: number; viewport: { width: number; height: number } }): Promise<{ newPage(): Promise<Page> }>;
  close(): Promise<void>;
}
export interface Chromium { launch(): Promise<Browser> }

/** Playwright's chromium from the project or the npx cache. */
export async function importChromium(): Promise<{ chromium: Chromium }> {
  const pick = (m: { chromium?: Chromium; default?: { chromium: Chromium } }) => (m.chromium ? { chromium: m.chromium } : (m.default as { chromium: Chromium }));
  const name = "playwright"; // not a dependency: keep the bundler away from it
  try { return pick(await import(name)); } catch { /* not a local dep */ }
  const npxRoot = join(homedir(), ".npm/_npx");
  if (existsSync(npxRoot)) {
    for (const d of readdirSync(npxRoot)) {
      const entry = join(npxRoot, d, "node_modules/playwright/index.js");
      if (existsSync(entry)) return pick(await import(pathToFileURL(entry).href));
    }
  }
  throw new Error("playwright not found — install it once: `npx playwright install chromium` (or add playwright as a dep).");
}
