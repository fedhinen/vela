// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// The esbuild options that bundle the TypeScript server (server/**): runtime
// npm dependencies external, the core bundled from its TypeScript sources
// (public entries, "source" condition).
// Shared by build-server.mjs (dist/server/) and build-schema.mjs (schema/).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME_DEPS = Object.keys(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf-8")).dependencies ?? {});

export const serverBuildOptions = {
  absWorkingDir: ROOT,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node18",
  // Runtime dependencies stay external (installed with the package); everything
  // else — the workspace core included — is bundled.
  external: RUNTIME_DEPS.flatMap((d) => [d, `${d}/*`]),
  // The core is bundled from its TypeScript sources through its public entries.
  conditions: ["source"],
  loader: { ".json": "json" },
  jsx: "automatic",
  legalComments: "inline",
  charset: "utf8",
  keepNames: true,
  sourcemap: false,
  write: false,
  logLevel: "warning",
};
