// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The Workspace port over the local disk.
//   * LocalWorkspace — any path; relative paths resolve from the working
//     directory (the stdio server and the CLI: the caller IS the local user).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import type { Workspace } from "#application/ports/index.ts";

abstract class FsWorkspace implements Workspace {
  abstract resolve(path: string, baseDir?: string): string;
  /** Enforce the access policy on an absolute path (no-op locally). */
  protected abstract guard(path: string): string;

  exists(path: string): boolean { return existsSync(this.guard(path)); }
  isFile(path: string): boolean { const p = this.guard(path); return existsSync(p) && statSync(p).isFile(); }
  size(path: string): number { return statSync(this.guard(path)).size; }
  readText(path: string): string { return readFileSync(this.guard(path), "utf-8"); }
  readBytes(path: string): Uint8Array { return readFileSync(this.guard(path)); }
  list(path: string): string[] { return readdirSync(this.guard(path)); }
  writeText(path: string, text: string): void {
    const p = this.guard(path);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, text, "utf-8");
  }
  writeBytes(path: string, bytes: Uint8Array): void {
    const p = this.guard(path);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, bytes);
  }
  remove(path: string): void { rmSync(this.guard(path), { recursive: true, force: true }); }
  dirname(path: string): string { return dirname(path); }
  join(...parts: string[]): string { return join(...parts); }
}

/** Unrestricted local disk. `cwd`: what relative paths resolve from (default process.cwd() at call time). */
export class LocalWorkspace extends FsWorkspace {
  private readonly cwd: string | undefined;
  constructor(cwd?: string) { super(); this.cwd = cwd; }
  resolve(path: string, baseDir?: string): string {
    return isAbsolute(path) ? path : resolve(baseDir ?? this.cwd ?? process.cwd(), path);
  }
  protected guard(path: string): string { return path; }
}
