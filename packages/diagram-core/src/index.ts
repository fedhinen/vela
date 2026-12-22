// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// @aws-sample-live-diagram/core — the diagram engine of the drawio MCP: pure
// vocabulary (tones, group variants, membership, icons), the flow / sequence /
// compound layouts, and the document schemas.
export * from "#core/domain/tones.ts";
export * from "#core/domain/groupVariants.ts";
export * from "#core/domain/membership.ts";
export * from "#core/domain/layout.ts";
// Flow-diagram layout (workflow / data-flow / lifecycle). Pure.
export { layoutFlow, flowActiveSet, flowFrame } from "#core/domain/flowLayout.ts";
export type { Point, FlowLayoutNode, FlowLayoutEdge, FlowLayoutInput, FlowLayoutOptions, FlowShape, FlowNodeBox, FlowBBox, FlowEdgeGeom, FlowLayout, FlowStepRef, FlowFrame } from "#core/domain/flowLayout.ts";
// UML sequence layout. Pure.
export { layoutSequence, sequenceHeadBoxW } from "#core/domain/sequenceLayout.ts";
export type { SeqLayoutText, SeqLayoutParticipant, SeqLayoutEvent, SeqLayoutFragment, SeqLayoutGroup, SequenceLayoutInput, SequenceLayoutOptions, SeqActivation, SeqGeomBase, SeqEventGeom, SequenceLayout } from "#core/domain/sequenceLayout.ts";
// Icon catalogs (service name / AWS4 shape → icon file) and the resolver. Pure data.
export { SERVICE_ICONS, SHAPE_ICONS, DARK_VARIANT_BASES, MONO_INVERT_RES, iconForService, iconForShape, withServiceIcon, iconFilterKind, normTokens } from "#core/domain/icons.ts";
export type { IconFilterKind, ServiceName } from "#core/domain/icons.ts";
// Architecture + UML sequence document schemas (JSON Schema) and validators. Pure.
export * from "#core/domain/schemas/index.ts";
export type { JsonSchema, JsonSchemaType, ValidationResult } from "#core/domain/schemas/jsonSchema.ts";
export { planCompoundLayout, planLayeredLayout, isRadialLayout, radialCompoundLayout, groupStyle } from "#core/domain/compoundLayout.ts";
export type { EngineGroup, LayoutOptions, GroupNodeData as GroupLayoutData, GroupLayoutNode, Positioned, ElkLayoutResult, CompoundGraphPlan, LayeredPlan, GroupStyle } from "#core/domain/compoundLayout.ts";
export type { LayoutGraph, LayoutGraphNode, LayoutGraphEdge, LayoutEdgeSection, LayeredGraph, LayeredGraphOptions, LayeredNode, LayeredEdge, LayeredEdgeLabel, LayeredNodeBox, LayeredEdgeRoute, LayeredLayout } from "#core/domain/layoutGraph.ts";
export { createCompoundLayout } from "#core/application/layout.ts";
export type { CompoundLayout, CompoundLayoutPorts, CompoundLayoutResult } from "#core/application/layout.ts";
export type { LayoutEngine, LayeredLayoutEngine } from "#core/ports/index.ts";
