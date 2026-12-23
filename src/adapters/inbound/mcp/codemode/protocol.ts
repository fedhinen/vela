// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
//
// What the Node server (./runtime.ts) and the workerd host (./worker.ts) send
// each other. No imports: it is type-checked on both sides.

export interface ToolDescriptor { name: string; description: string; inputSchema: Record<string, unknown> }

/** Node → worker: one operation of the durable runtime. */
export type OpRequest = { tools: ToolDescriptor[]; timeout: number } & (
  | { op: "execute"; code: string }
  | { op: "save"; name: string; executionId: string; description?: string }
  | { op: "delete"; name: string }
);

/** Worker → Node (HOST binding): one tool call, and its answer. */
export interface HostCall { name: string; args: unknown }
export type HostAnswer = { result: unknown } | { error: string };
