// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Command line for the same operations the MCP tools expose (no server, no
// network port). The entry point runs this when its first argument is a
// command; with no arguments it stays the MCP server.
//
//   render <spec.json> [--out file.html] [--layout name|layout.json] [--no-spec] [--no-build]
//   validate <spec.json>
import type { Application } from "#application/index.ts";
import { readJsonFile } from "#application/use-cases/files.ts";
import type { Workspace } from "#application/ports/index.ts";
import { formatValidationReport } from "#domain/architecture/validate.ts";
import { formatLayoutWarnings, formatSpecErrors, unknownFieldWarnings } from "#domain/render/spec.ts";
import { htmlDiagramInputSchema } from "#domain/schemas/architecture.ts";

export const CLI_COMMANDS = ["render", "validate", "help", "--help", "-h"];

const USAGE = `Usage:
  render <spec.json> [--out file.html] [--layout <name|layout.json>] [--no-spec] [--no-build]
      Validate a diagram spec (the generate_html_diagram input) and write the HTML,
      <name>.elements.json and <name>.spec.json next to it (never over the input).
  validate <spec.json>                 Check a spec (schema errors; notes for unknown fields).`;

// Flags per command: value flags need a value, switches take none; anything else
// is an error (a typo must not be silently ignored).
const FLAGS: Record<string, { value: string[]; switch: string[] }> = {
  render: { value: ["out", "layout"], switch: ["no-spec", "no-build"] },
  validate: { value: [], switch: [] },
};

/** A usage problem: printed with the usage text (other errors print alone). */
class UsageError extends Error {}

type Options = Record<string, string | boolean>;

function parseArgs(cmd: string | undefined, args: string[]): { pos: string[]; opt: Options } {
  const pos: string[] = [];
  const opt: Options = {};
  const spec = (cmd && FLAGS[cmd]) || { value: [], switch: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const name = a.slice(2);
    if (spec.switch.includes(name)) { opt[name.startsWith("no-") ? name.slice(3) : name] = !name.startsWith("no-"); continue; }
    if (spec.value.includes(name)) {
      const v = args[i + 1];
      if (v === undefined || v.startsWith("--")) throw new UsageError(`${cmd}: --${name} needs a value`);
      opt[name] = v; i++;
      continue;
    }
    throw new UsageError(`${cmd}: unknown option ${a}`);
  }
  return { pos, opt };
}

/** Where the CLI writes (process.stdout / process.stderr in the composition root). */
export interface CliStreams {
  stdout: { write(s: string): unknown };
  stderr: { write(s: string): unknown };
}

const print = (out: CliStreams["stdout"], v: unknown) => out.write((typeof v === "string" ? v : JSON.stringify(v, null, 2)) + "\n");
const str = (v: string | boolean | undefined): string | undefined => (typeof v === "string" ? v : undefined);

export async function runCli(argv: string[], { app, workspace, stdout, stderr }: CliStreams & { app: Application; workspace: Workspace }): Promise<number> {
  const [cmd, ...rest] = argv;
  try {
    if (cmd && !CLI_COMMANDS.includes(cmd)) throw new UsageError(`unknown command "${cmd}"`);
    const { pos, opt } = parseArgs(cmd, rest);
    if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") { print(stdout, USAGE); return 0; }
    if (cmd === "render") {
      if (!pos[0]) throw new UsageError("render: spec file required");
      const r = await app.rendering.renderSpecFile(pos[0], { outPath: str(opt.out), layout: str(opt.layout), writeSpec: opt.spec !== false, autoBuild: opt.build !== false });
      print(stdout, `Interactive diagram saved: ${r.out}${r.layout ? ` (layout: ${r.layout})` : ""}${r.jsonPath ? `\nElements JSON: ${r.jsonPath}` : ""}${r.specOut ? `\nSpec JSON: ${r.specOut}` : ""}${formatValidationReport(r.report)}${formatLayoutWarnings(r.warnings)}`);
      return 0;
    }
    if (cmd === "validate") {
      // Check a spec without writing anything: schema errors (exit 1) and notes
      // for fields the schema does not know (exit 0, printed).
      if (!pos[0]) throw new UsageError("validate: spec file required");
      const raw = readJsonFile(workspace, pos[0]);
      const parsed = htmlDiagramInputSchema.safeParse(raw);
      if (!parsed.success) { print(stderr, `Invalid diagram spec (${pos[0]}):\n${formatSpecErrors(parsed.error)}`); return 1; }
      const notes = unknownFieldWarnings(raw, parsed.data);
      print(stdout, `Spec is valid: ${pos[0]}${formatLayoutWarnings(notes)}`);
      return 0;
    }
    throw new UsageError(`unknown command "${cmd}"`);
  } catch (e) {
    // The usage text helps only when the command line itself was wrong.
    const message = e instanceof Error ? e.message : String(e);
    print(stderr, e instanceof UsageError ? `Error: ${message}\n\n${USAGE}` : `Error: ${message}`);
    return 1;
  }
}
