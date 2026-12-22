// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// Post-generation validation pass over the diagram IR (services + connections +
// groups). Zod (schemas.js) only checks the SHAPE of the tool input;
// this pass checks that the model is well-formed and renderable: dangling
// connection endpoints, duplicate ids, orphan nodes, services with no AWS4 shape, broken
// parent references and group cycles.
//
// Every finding carries a STABLE rule code (see RULES) so downstream tooling can
// match on it. Where a fix is unambiguous and non-destructive to intent, the
// pass auto-repairs the IR and logs a receipt of exactly what it changed; the
// repaired IR is what the render tools then hand to the generator.
import { iconKey } from "#domain/providers/index.ts";
import { plainText } from "#domain/shared/drawio.ts";
import type { LangText } from "#domain/schemas/architecture.ts";

export type Severity = "error" | "warning" | "info";
export type RuleCode = keyof typeof RULES;
export interface Finding { code: RuleCode; severity: Severity; message: string; ids: unknown[] }
export interface Receipt { code: RuleCode; action: string; detail: string }
export interface ValidationReport {
  ok: boolean;
  summary: string;
  counts: Record<Severity, number>;
  findings: Finding[];
  receipts: Receipt[];
}
/** The fields of the IR the pass reads (any extra field is carried through untouched). */
export interface VService { id: string; service?: LangText; shape?: string; external?: boolean; parentId?: string; [field: string]: unknown }
export interface VConnection { id: string; source: string; target: string; [field: string]: unknown }
export interface VGroup { id: string; parent?: string; [field: string]: unknown }
/** Tolerated holes in the IR arrays (the pass skips them). */
type Maybe<T> = T | null | undefined;
export interface ValidateInput<S, C, G> {
  services?: readonly S[];
  connections?: readonly C[];
  groups?: readonly G[];
}
/** The (possibly rewritten) IR — the very input arrays when nothing changed. */
export interface RepairedIR<S, C, G> {
  services: readonly S[];
  connections: readonly C[];
  groups: readonly G[];
}
export interface ValidateResult<S, C, G> { report: ValidationReport; repaired: RepairedIR<S, C, G> }


// Stable rule codes. Keep these strings frozen — they are a public contract.
export const RULES: Record<"DANGLING_ENDPOINT" | "DUP_SERVICE_ID" | "DUP_CONNECTION_ID" | "DUP_GROUP_ID" | "ORPHAN_NODE" | "MISSING_SHAPE" | "BAD_PARENT" | "GROUP_CYCLE" | "SELF_LOOP", { severity: Severity; repairable: boolean }> = {
  DANGLING_ENDPOINT: { severity: "error", repairable: true },
  DUP_SERVICE_ID:    { severity: "error", repairable: false },
  DUP_CONNECTION_ID: { severity: "warning", repairable: true },
  DUP_GROUP_ID:      { severity: "error", repairable: false },
  ORPHAN_NODE:       { severity: "warning", repairable: false },
  MISSING_SHAPE:     { severity: "warning", repairable: false },
  BAD_PARENT:        { severity: "warning", repairable: true },
  GROUP_CYCLE:       { severity: "error", repairable: true },
  SELF_LOOP:         { severity: "info", repairable: false },
};

const IMPLICIT_NODE_IDS = new Set<string>(["users"]);

// Validate + (optionally) auto-repair a diagram IR.
//   input  : { services, connections, groups? }
//   options: { repair?: boolean = true }
// returns  : { report, repaired }
//   report  : { ok, summary, findings:[{code,severity,message,ids}], receipts:[{code,action,detail}] }
//   repaired: the (possibly rewritten) IR — identical arrays when nothing changed.
export function validateDiagram<S extends Maybe<VService>, C extends Maybe<VConnection>, G extends Maybe<VGroup>>(input: ValidateInput<S, C, G>, options: { repair?: boolean } = {}): ValidateResult<S, C, G> {
  const repair = options.repair !== false;
  const services: readonly S[] = Array.isArray(input.services) ? input.services : [];
  const connections: readonly C[] = Array.isArray(input.connections) ? input.connections : [];
  const groups: readonly G[] = Array.isArray(input.groups) ? input.groups : [];

  const findings: Finding[] = [];
  const receipts: Receipt[] = [];
  const add = (code: RuleCode, message: string, ids: unknown[]) => findings.push({ code, severity: RULES[code]?.severity || "warning", message, ids });
  const receipt = (code: RuleCode, action: string, detail: string) => receipts.push({ code, action, detail });

  // ── Node id universe (services + implicit `users`) ────────────────────────
  const serviceIds = new Set<string>();
  for (const s of services) {
    if (!s || s.id == null) continue;
    if (serviceIds.has(s.id)) add("DUP_SERVICE_ID", `Duplicate service id "${s.id}" — ids must be unique (React keys, connection endpoints). Rename one; not auto-fixed to avoid re-pointing the wrong connections.`, [s.id]);
    serviceIds.add(s.id);
  }
  const nodeIds = new Set<string>([...serviceIds, ...IMPLICIT_NODE_IDS]);

  // ── Group ids + parent references + cycles ────────────────────────────────
  const groupIds = new Set<string>();
  for (const g of groups) {
    if (!g || g.id == null) continue;
    if (groupIds.has(g.id)) add("DUP_GROUP_ID", `Duplicate group id "${g.id}".`, [g.id]);
    groupIds.add(g.id);
  }
  // Repaired copies are built lazily (only when a fix touches them).
  let repairedGroups = groups;
  const rewriteGroup = (id: string, patch: Partial<VGroup>) => {
    repairedGroups = (repairedGroups === groups ? groups.slice() : repairedGroups)
      .map(g => (g && g.id === id ? { ...g, ...patch } : g));
  };
  // Bad group.parent → group points at a non-existent parent.
  for (const g of groups) {
    if (g && g.parent != null && !groupIds.has(g.parent)) {
      add("BAD_PARENT", `Group "${g.id}" has parent "${g.parent}" which is not a declared group.`, [g.id, g.parent]);
      if (repair) { rewriteGroup(g.id, { parent: undefined }); receipt("BAD_PARENT", "cleared-group-parent", `group "${g.id}": dropped missing parent "${g.parent}" (now a root container)`); }
    }
  }
  // Group parent cycles (walk each chain; break the first back-edge we hit).
  const parentOf = new Map<string | undefined, string | undefined>(repairedGroups.map(g => [g?.id, g?.parent]));
  for (const g of repairedGroups) {
    if (!g || g.parent == null) continue;
    const seen = new Set<string>([g.id]);
    let p: string | undefined = g.parent;
    while (p != null && parentOf.has(p)) {
      if (seen.has(p)) {
        add("GROUP_CYCLE", `Group "${g.id}" is part of a parent cycle (…→ "${p}" →…).`, [g.id, p]);
        if (repair) { rewriteGroup(g.id, { parent: undefined }); parentOf.set(g.id, undefined); receipt("GROUP_CYCLE", "broke-cycle", `group "${g.id}": cleared parent to break a containment cycle`); }
        break;
      }
      seen.add(p);
      p = parentOf.get(p);
    }
  }

  // ── Service parentId references ───────────────────────────────────────────
  let repairedServices = services;
  const rewriteService = (id: string, patch: Partial<VService>) => {
    repairedServices = (repairedServices === services ? services.slice() : repairedServices)
      .map(s => (s && s.id === id ? { ...s, ...patch } : s));
  };
  const validGroupIds = new Set<string | undefined>(repairedGroups.map(g => g?.id));
  for (const s of services) {
    if (s && s.parentId != null && !validGroupIds.has(s.parentId)) {
      add("BAD_PARENT", `Service "${s.id}" has parentId "${s.parentId}" which is not a declared group.`, [s.id, s.parentId]);
      if (repair) { rewriteService(s.id, { parentId: undefined }); receipt("BAD_PARENT", "cleared-parentId", `service "${s.id}": dropped missing parentId "${s.parentId}"`); }
    }
  }

  // ── Connections: dangling endpoints, self-loops, duplicate ids ────────────
  const touched = new Set<string>();      // node ids that appear on at least one kept edge
  const seenConnIds = new Set<string>();
  const usedConnIds = new Set<string>(connections.map(c => c?.id).filter((id): id is string => Boolean(id)));
  let repairedConnections = connections;
  let connMutated = false;
  const keptConnections: C[] = [];
  for (const c of connections) {
    if (!c) { continue; }
    const badSource = c.source != null && !nodeIds.has(c.source);
    const badTarget = c.target != null && !nodeIds.has(c.target);
    if (badSource || badTarget) {
      const which = [badSource ? `source "${c.source}"` : null, badTarget ? `target "${c.target}"` : null].filter(Boolean).join(" and ");
      add("DANGLING_ENDPOINT", `Connection "${c.id}" has dangling ${which} (no such node).`, [c.id, badSource ? c.source : null, badTarget ? c.target : null].filter(Boolean));
      if (repair) { connMutated = true; receipt("DANGLING_ENDPOINT", "dropped-connection", `connection "${c.id}": removed — ${which} does not resolve to a node`); continue; }
      keptConnections.push(c);
      continue;
    }
    if (c.source != null && c.source === c.target) add("SELF_LOOP", `Connection "${c.id}" is a self-loop (source === target === "${c.source}").`, [c.id, c.source]);
    // Duplicate connection id → collides as a React key. Suffix-rename the dup.
    let outC: C = c;
    if (c.id != null && seenConnIds.has(c.id)) {
      let n = 2, nid = `${c.id}-${n}`;
      while (usedConnIds.has(nid) || seenConnIds.has(nid)) { n += 1; nid = `${c.id}-${n}`; }
      add("DUP_CONNECTION_ID", `Duplicate connection id "${c.id}".`, [c.id]);
      if (repair) { outC = { ...c, id: nid }; usedConnIds.add(nid); connMutated = true; receipt("DUP_CONNECTION_ID", "renamed-connection", `connection "${c.id}" → "${nid}" (unique id)`); }
    }
    if (outC.id != null) seenConnIds.add(outC.id);
    if (outC.source != null) touched.add(outC.source);
    if (outC.target != null) touched.add(outC.target);
    keptConnections.push(outC);
  }
  if (connMutated) repairedConnections = keptConnections;

  // ── Orphan nodes (a real service touched by no connection) ────────────────
  for (const s of services) {
    if (!s || s.id == null || IMPLICIT_NODE_IDS.has(s.id)) continue;
    if (!touched.has(s.id)) add("ORPHAN_NODE", `Service "${s.id}" is not referenced by any connection (isolated node).`, [s.id]);
  }

  // ── No drawable shape: draw.io would draw an empty icon ──────────────────────
  for (const s of repairedServices) {
    if (!s || s.external || IMPLICIT_NODE_IDS.has(s.id) || iconKey(s.provider as string | undefined, s.shape as string | undefined, plainText(s.service))) continue;
    add("MISSING_SHAPE", `Service "${s.id}" (service: ${JSON.stringify(s.service)}${s.shape ? `, shape: ${JSON.stringify(s.shape)}` : ""}) resolves to NO drawable ${String(s.provider ?? "aws")} shape. Give it a canonical service name of its provider or an explicit \`shape\` (list_shapes).`, [s.id]);
  }


  // ── Summary ───────────────────────────────────────────────────────────────
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const f of findings) counts[f.severity] = (counts[f.severity] || 0) + 1;
  const report: ValidationReport = {
    ok: counts.error === 0,
    summary: `${findings.length} finding(s): ${counts.error} error, ${counts.warning} warning, ${counts.info} info; ${receipts.length} auto-repair(s).`,
    counts,
    findings,
    receipts,
  };
  const repaired: RepairedIR<S, C, G> = {
    services: repairedServices,
    connections: repairedConnections,
    groups: repairedGroups,
  };
  return { report, repaired };
}

// Render a compact human-readable block for the MCP tool text result.
export function formatValidationReport(report: ValidationReport | null | undefined): string {
  if (!report) return "";
  if (!report.findings.length) return "\n\n✅ Validation: no issues found.";
  const order: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
  const lines = report.findings
    .slice()
    .sort((a, b) => (order[a.severity] - order[b.severity]))
    .map(f => `  [${f.severity.toUpperCase()}] ${f.code}: ${f.message}`);
  let out = `\n\n🔎 Validation — ${report.summary}\n${lines.join("\n")}`;
  if (report.receipts.length) {
    out += `\n\n🔧 Auto-repairs applied:\n${report.receipts.map(r => `  • ${r.code} — ${r.detail}`).join("\n")}`;
  }
  return out;
}
