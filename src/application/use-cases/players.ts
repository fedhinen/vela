// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The standalone diagram writers: the UML sequence, the flow kinds
// (workflow / dataflow / lifecycle) and the typed diagrams, each as one .drawio file.
import { generateFlowDrawio } from "#domain/flow/drawio-flow.ts";
import type { FlowDrawioInput } from "#domain/flow/drawio-flow.ts";
import { generateSequenceDrawio } from "#domain/sequence/drawio-sequence.ts";
import type { SequenceDrawioInput } from "#domain/sequence/drawio-sequence.ts";
import { generateTypedDrawio } from "#domain/typed/drawio-typed.ts";
import type { WrittenFile } from "#application/ports/index.ts";
import type { AppDeps } from "./deps.ts";
import { WrittenFiles } from "./files.ts";

export function createPlayers(deps: AppDeps) {
  const { workspace: ws } = deps;
  return {
    writeSequence(outputPath: string, input: SequenceDrawioInput): { written: WrittenFile[] } {
      const files = new WrittenFiles(ws);
      const out = ws.resolve(outputPath);
      files.text(out, generateSequenceDrawio(input));
      return { written: files.list };
    },
    async writeFlow(outputPath: string, input: FlowDrawioInput): Promise<{ written: WrittenFile[] }> {
      const files = new WrittenFiles(ws);
      const out = ws.resolve(outputPath);
      files.text(out, await generateFlowDrawio(input));
      return { written: files.list };
    },
    /** A typed diagram: invalid documents write nothing and return the spec's messages. */
    writeTyped(outputPath: string, doc: unknown): { written: WrittenFile[] } | { errors: string[] } {
      const r = generateTypedDrawio(doc);
      if (!r.ok) return { errors: r.errors };
      const files = new WrittenFiles(ws);
      files.text(ws.resolve(outputPath), r.xml);
      return { written: files.list };
    },
  };
}
export type Players = ReturnType<typeof createPlayers>;
