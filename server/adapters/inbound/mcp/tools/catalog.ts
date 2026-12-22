// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// Reference data: service configs, draw.io shapes, icon lookup and the icon install.
import { z } from "zod";
import type { Application } from "#application/index.ts";
import { failure, text, tool } from "#adapters/inbound/mcp/tool.ts";
import type { ToolDef } from "#adapters/inbound/mcp/tool.ts";

export function catalogTools(app: Application): ToolDef[] {
  return [
    tool("list_service_configs",
      "List a service's IaC config fields (CDK/TF properties) — useful when authoring a node's config.iac. For pricing, hand the diagram's sidecar .json to a pricing app such as aws-cost-app-mcp.",
      { service: z.string().optional().describe("Filter by service name (partial match). Omit to list all.") },
      ({ service }) => {
    if (!service) {
      const names = app.catalog.serviceNames();
      return text("Available services (" + names.length + "):\n" + names.join("\n") + "\n\nConfig schema: { iac: [...], label: \"...\" }");
    }
    const matches = app.catalog.serviceConfigs(service);
    if (!matches.length) return text(`No config found for "${service}".`);
    return text(JSON.stringify(matches.map(m => ({ service: m.service, iac: m.fields })), null, 2));
  }),
    tool("list_shapes",
      "List common AWS4 drawio shape names for the .drawio path (auto_generate_diagram/generate_diagram, field `shape`). For the interactive HTML path use service display names + resolve_icon instead.",
      { category: z.string().optional() },
      ({ category }) => text(JSON.stringify(app.catalog.shapes(category), null, 2))),
    tool("resolve_icon",
      "Resolve an AWS service display name to its icon filename. Omit `service` to list all mapped services. The generator auto-resolves icons from service names, so passing `icon` in services is optional.",
      { service: z.string().optional().describe("Service display name, e.g. 'Amazon RDS', 'AWS Lambda'") },
      ({ service }) => {
    if (!service) {
      const names = app.icons.mappedServices();
      return text(`Mapped services (${names.length}):\n${names.join("\n")}`);
    }
    const file = app.icons.resolve(service);
    return text(file
      ? `${service} -> ${file}`
      : `No icon mapping for "${service}". It will fall back to a category-colored initial. Pass an explicit icon (e.g. 'aws-icons/<name>.svg') if needed.`);
  }),
    tool("setup_icons",
      "Install the AWS Architecture Icons (once per machine) so diagrams render real service icons instead of category-colored initials. Call this when a generate/validate result reports unresolved icons. With no argument it picks up the newest Icon-package*.zip (or older Asset-Package*.zip) from ~/Downloads/~/Desktop; if none is there, it returns the download instructions to relay to the user. Icons install to ~/.aws-architecture-icons and are shared by every copy of this server.",
      {
    source: z.string().optional().describe("Path to the icon package .zip (Icon-package_<date>.zip) (or an already-extracted directory). Omit to auto-detect the newest download."),
    dest: z.string().optional().describe("Install somewhere other than the shared ~/.aws-architecture-icons cache."),
    force: z.boolean().optional().describe("Re-install even when icons are already available."),
  },
      ({ source, dest, force }) => {
    const r = app.icons.setup({ source, dest, force });
    if (r.status === "already") return text(`Icons already installed: ${r.count} file(s) in ${r.root}. Nothing to do (pass force:true to re-install).`);
    return text(r.installed
      ? `${r.output.trim()}\n\nIcon root now: ${r.root}. Re-generate the diagram to pick the icons up.`
      : `${r.output.trim()}\n\nNo icons installed yet — relay the download steps above to the user, then call setup_icons again.`);
  }),
  ];
}
