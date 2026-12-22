// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// @aws-sample-live-diagram/core — framework-agnostic diagram vocabulary shared by the
// aws-live-diagram MCP and downstream renderers (slides).
//
// Pure, dependency-free primitives (safe to import from anywhere):
export * from "#core/domain/tones.ts";
export * from "#core/domain/diagramTheme.ts";
export * from "#core/domain/groupVariants.ts";
export * from "#core/domain/membership.ts";
export * from "#core/domain/i18n.ts";
export * from "#core/domain/layout.ts";
// Diagram model: node/edge builders, groupStyle, and the serializer
// (nodes/edges → {services, connections, groups}). Pure (only i18n) — safe here.
export * from "#core/domain/diagramModel.ts";
// Flow-diagram layout (workflow / data-flow / lifecycle) — the one layered
// layout shared by the MCP's HTML flow player and <FlowPlayer>. Pure.
export { layoutFlow, flowActiveSet, flowFrame } from "#core/domain/flowLayout.ts";
export type { Point, FlowLayoutNode, FlowLayoutEdge, FlowLayoutInput, FlowLayoutOptions, FlowShape, FlowNodeBox, FlowBBox, FlowEdgeGeom, FlowLayout, FlowStepRef, FlowFrame } from "#core/domain/flowLayout.ts";
// UML sequence layout — shared by <SequencePlayer> and the MCP's HTML player. Pure.
export { layoutSequence, sequenceHeadBoxW } from "#core/domain/sequenceLayout.ts";
export type { SeqLayoutText, SeqLayoutParticipant, SeqLayoutEvent, SeqLayoutFragment, SeqLayoutGroup, SequenceLayoutInput, SequenceLayoutOptions, SeqActivation, SeqGeomBase, SeqEventGeom, SequenceLayout } from "#core/domain/sequenceLayout.ts";
// Icon catalogs (service name / AWS4 shape → icon file) and the resolver. Pure data.
export { SERVICE_ICONS, SHAPE_ICONS, DARK_VARIANT_BASES, MONO_INVERT_RES, iconForService, iconForShape, withServiceIcon, iconFilterKind, normTokens } from "#core/domain/icons.ts";
export type { IconFilterKind, ServiceName } from "#core/domain/icons.ts";
// Architecture + UML sequence document schemas (JSON Schema) and validators. Pure.
export * from "#core/domain/schemas/index.ts";
// JSON Schema subset + validator result shared by every document schema (types only).
export type { JsonSchema, JsonSchemaType, ValidationResult } from "#core/domain/schemas/jsonSchema.ts";
// Plain-text summaries of architecture / sequence documents (a11y, exports). Pure.
// Inline mini-markdown grammar (tokens, escaped HTML) and the URL sanitizer. Pure.
// Cost estimate links: several estimates per environment. Pure.
// Code blocks of a beat (codeBlocks / codeSplit: "markers"). Pure.
// App-shell values: formulas over spec data + display formatting. Pure.
export { evalExpr, formatValue, displayValue, textValue, exprRefs, OPS as APP_OPS, APP_GLYPH_NAMES } from "#core/domain/appData.ts";
export type { AppOp, AppExpr, AppValue, AppFormat, AppDisplayValue, AppData, AppMetrics } from "#core/domain/appData.ts";
// Compound layout: the pure plan/read halves (domain) and the use case over the
// LayoutEngine port (application). The engines themselves (elkjs, dagre) are
// NOT here — "@aws-sample-live-diagram/core/layout-engine" composes them, so the
// pure "." entry stays dependency-free.
export { planCompoundLayout, planLayeredLayout, isRadialLayout, radialCompoundLayout } from "#core/domain/compoundLayout.ts";
export type { EngineGroup, LayoutOptions, GroupNodeData as GroupLayoutData, GroupLayoutNode, Positioned, ElkLayoutResult, CompoundGraphPlan, LayeredPlan } from "#core/domain/compoundLayout.ts";
export type { LayoutGraph, LayoutGraphNode, LayoutGraphEdge, LayoutEdgeSection, LayeredGraph, LayeredGraphOptions, LayeredNode, LayeredEdge, LayeredEdgeLabel, LayeredNodeBox, LayeredEdgeRoute, LayeredLayout } from "#core/domain/layoutGraph.ts";
export { createCompoundLayout } from "#core/application/layout.ts";
export type { CompoundLayout, CompoundLayoutPorts, CompoundLayoutResult } from "#core/application/layout.ts";
// Use cases behind the components (pure, or over the ports below).
// The ports (types only): what the core needs from its host.
export type { LayoutEngine, LayeredLayoutEngine } from "#core/ports/index.ts";
