// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: swimlane ───
// Process across lanes (BPMN-lite): horizontal lanes (actors/systems) stacked
// vertically, steps placed in a lane at a column (order position, left→right),
// and flows between steps (orthogonal arrows, incl. lane changes and loops).
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
import type { DiagramTone } from '#domain/shared/tones.ts'
const tone: JsonSchema = { type: 'string', enum: ['accent', 'info', 'success', 'warn', 'danger', 'neutral', 'purple', 'teal', 'pink'], description: 'Cor da raia (padrão: paleta)' }

export interface SwimlaneLane {
  id: string;
  label: string;
  tone?: DiagramTone;
}
export interface SwimlaneStep {
  id: string;
  lane: string;
  label: string;
  col: number;
  type?: "task" | "start" | "end" | "decision";
}
export interface SwimlaneFlow {
  from: string;
  to: string;
  label?: string;
}
/** A `kind: 'swimlane'` document (title/subtitle/kind from TypedDocBase). */
export interface SwimlaneDoc extends TypedDocBase {
  lanes: SwimlaneLane[];
  steps: SwimlaneStep[];
  flows?: SwimlaneFlow[];
}

const spec: TypedDiagramSpec<SwimlaneDoc> = {
  kind: 'swimlane',
  label: 'Raias (swimlane)',
  description: 'Processo atravessando raias (atores ou sistemas), com etapas, decisões e fluxos.',
  category: 'process',
  schema: {
    type: 'object',
    required: ['lanes', 'steps'],
    additionalProperties: false,
    properties: {
      lanes: {
        type: 'array', minItems: 1, maxItems: 12, 'x-label': 'Raias', 'x-item-title': 'label',
        description: 'Raias de cima para baixo (atores, áreas ou sistemas)',
        items: {
          type: 'object', required: ['id', 'label'], additionalProperties: false,
          properties: { id: { type: 'string' }, label: { type: 'string', description: 'Nome da raia' }, tone },
        },
      },
      steps: {
        type: 'array', minItems: 1, maxItems: 80, 'x-label': 'Etapas', 'x-item-title': 'label',
        items: {
          type: 'object', required: ['id', 'lane', 'label', 'col'], additionalProperties: false,
          properties: {
            id: { type: 'string' },
            lane: { type: 'string', 'x-ref': 'lanes[].id', description: 'Raia da etapa' },
            label: { type: 'string', description: 'Texto da etapa' },
            col: { type: 'number', description: 'Posição na ordem (coluna, da esquerda para a direita)' },
            type: { type: 'string', enum: ['task', 'start', 'end', 'decision'], description: 'task (padrão), start (início), end (fim) ou decision (decisão)' },
          },
        },
      },
      flows: {
        type: 'array', maxItems: 160, 'x-label': 'Fluxos', 'x-item-title': 'label',
        items: {
          type: 'object', required: ['from', 'to'], additionalProperties: false,
          properties: {
            from: { type: 'string', 'x-ref': 'steps[].id', description: 'Etapa de origem' },
            to: { type: 'string', 'x-ref': 'steps[].id', description: 'Etapa de destino' },
            label: { type: 'string', description: 'Rótulo do fluxo (ex.: Sim / Não)' },
          },
        },
      },
    },
  },
  unique: ['lanes[].id', 'steps[].id'],
  refs: [
    { from: 'steps[].lane', to: 'lanes[].id' },
    { from: 'flows[].from', to: 'steps[].id' },
    { from: 'flows[].to', to: 'steps[].id' },
  ],
  empty: (title = 'Solicitação de serviço pelo cidadão') => ({
    kind: 'swimlane', title,
    lanes: [
      { id: 'cid', label: 'Cidadão', tone: 'info' },
      { id: 'portal', label: 'Portal gov.br', tone: 'accent' },
      { id: 'back', label: 'Backend (AWS)', tone: 'teal' },
      { id: 'ana', label: 'Analista', tone: 'purple' },
    ],
    steps: [
      { id: 's0', lane: 'cid', label: 'Necessidade do serviço', col: 0, type: 'start' },
      { id: 's1', lane: 'cid', label: 'Preenche o pedido', col: 1 },
      { id: 's2', lane: 'portal', label: 'Autentica e valida dados', col: 2 },
      { id: 's3', lane: 'back', label: 'Registra no Amazon DynamoDB', col: 3 },
      { id: 's4', lane: 'back', label: 'Elegível automaticamente?', col: 4, type: 'decision' },
      { id: 's5', lane: 'ana', label: 'Analisa documentos', col: 5 },
      { id: 's6', lane: 'back', label: 'Emite comprovante', col: 6 },
      { id: 's7', lane: 'cid', label: 'Recebe notificação', col: 7, type: 'end' },
    ],
    flows: [
      { from: 's0', to: 's1' },
      { from: 's1', to: 's2' },
      { from: 's2', to: 's3' },
      { from: 's3', to: 's4' },
      { from: 's4', to: 's6', label: 'Sim' },
      { from: 's4', to: 's5', label: 'Não' },
      { from: 's5', to: 's6' },
      { from: 's6', to: 's7' },
    ],
  }),
}

export default spec
