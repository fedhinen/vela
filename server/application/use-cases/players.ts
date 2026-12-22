// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// The standalone diagram writers: the UML sequence and the flow kinds
// (workflow / dataflow / lifecycle), each as one .drawio file.
import { generateFlowDrawio } from "#domain/flow/drawio-flow.ts";
import type { FlowDrawioInput } from "#domain/flow/drawio-flow.ts";
import { generateSequenceDrawio } from "#domain/sequence/drawio-sequence.ts";
import type { SequenceDrawioInput } from "#domain/sequence/drawio-sequence.ts";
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
    writeFlow(outputPath: string, input: FlowDrawioInput): { written: WrittenFile[] } {
      const files = new WrittenFiles(ws);
      const out = ws.resolve(outputPath);
      files.text(out, generateFlowDrawio(input));
      return { written: files.list };
    },
  };
}
export type Players = ReturnType<typeof createPlayers>;
