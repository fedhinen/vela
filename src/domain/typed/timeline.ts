// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: timeline ───
// Chronological events on an axis. Horizontal (cards alternate above/below the
// axis) or vertical (cards alternate left/right). `date` is a free label
// ('2024', '2024-03', 'T1/2025') — events are drawn in array order.
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
import type { DiagramTone } from '#domain/shared/tones.ts'
const tone: JsonSchema = { type: 'string', enum: ['accent', 'info', 'success', 'warn', 'danger', 'neutral', 'purple', 'teal', 'pink'], description: 'Cor semântica do evento' }

export interface TimelineEvent {
  id: string;
  date: string;
  label: string;
  desc?: string;
  tone?: DiagramTone;
}
/** A `kind: 'timeline'` document (title/subtitle/kind from TypedDocBase). */
export interface TimelineDoc extends TypedDocBase {
  orientation?: "horizontal" | "vertical";
  events: TimelineEvent[];
}

const spec: TypedDiagramSpec<TimelineDoc> = {
  kind: 'timeline',
  label: 'Linha do tempo',
  description: 'Eventos em ordem cronológica sobre um eixo (horizontal ou vertical).',
  category: 'planning',
  schema: {
    type: 'object',
    required: ['events'],
    additionalProperties: false,
    properties: {
      orientation: { type: 'string', enum: ['horizontal', 'vertical'], 'x-label': 'Orientação', description: 'horizontal (padrão): cartões acima/abaixo do eixo; vertical: à esquerda/direita' },
      events: {
        type: 'array', minItems: 1, maxItems: 40, 'x-label': 'Eventos', 'x-item-title': 'label',
        description: 'Eventos na ordem em que aparecem no eixo',
        items: {
          type: 'object', required: ['id', 'date', 'label'], additionalProperties: false,
          properties: {
            id: { type: 'string' },
            date: { type: 'string', description: 'Rótulo de data (ex.: 2024, 2024-03, T1/2025)' },
            label: { type: 'string', description: 'Título do evento' },
            desc: { type: 'string', 'x-multiline': true, description: 'Descrição curta (quebra em várias linhas)' },
            tone,
          },
        },
      },
    },
  },
  unique: ['events[].id'],
  refs: [],
  empty: (title = 'Jornada de adoção de IA generativa') => ({
    kind: 'timeline', title, orientation: 'horizontal',
    events: [
      { id: 'e1', date: 'Fev 2025', label: 'Descoberta', desc: 'Workshop de casos de uso com as áreas finalísticas', tone: 'neutral' },
      { id: 'e2', date: 'Abr 2025', label: 'PoC no Amazon Bedrock', desc: 'Assistente de atendimento com RAG sobre a base normativa', tone: 'info' },
      { id: 'e3', date: 'Jun 2025', label: 'Governança', desc: 'Guardrails, política de uso e comitê de IA responsável', tone: 'purple' },
      { id: 'e4', date: 'Set 2025', label: 'Piloto com servidores', desc: '300 usuários internos e avaliação de qualidade contínua', tone: 'teal' },
      { id: 'e5', date: 'Dez 2025', label: 'Produção', desc: 'Canal do cidadão com agentes e observabilidade ponta a ponta', tone: 'success' },
      { id: 'e6', date: '2026', label: 'Escala', desc: 'Novos domínios e reaproveitamento da plataforma', tone: 'accent' },
    ],
  }),
}

export default spec
