// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: kanban (board) ───
// Columns side by side (with WIP limits) and stacked cards with tags, owner
// avatar and a blocked indicator.
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
import type { DiagramTone } from '#domain/shared/tones.ts'
const tone: JsonSchema = { type: 'string', enum: ['accent', 'info', 'success', 'warn', 'danger', 'neutral', 'purple', 'teal', 'pink'] }

export interface KanbanColumn {
  id: string;
  label: string;
  limit?: number;
  tone?: DiagramTone;
}
export interface KanbanCard {
  id: string;
  column: string;
  title: string;
  tags?: string[];
  owner?: string;
  tone?: DiagramTone;
  blocked?: boolean;
}
/** A `kind: 'kanban'` document (title/subtitle/kind from TypedDocBase). */
export interface KanbanDoc extends TypedDocBase {
  columns: KanbanColumn[];
  cards: KanbanCard[];
}

const spec: TypedDiagramSpec<KanbanDoc> = {
  kind: 'kanban',
  label: 'Kanban',
  description: 'Quadro Kanban: colunas com limite de WIP e cartões com etiquetas, responsável e bloqueios.',
  category: 'planning',
  schema: {
    type: 'object',
    required: ['columns', 'cards'],
    additionalProperties: false,
    properties: {
      columns: {
        type: 'array', minItems: 1, maxItems: 12, 'x-label': 'Colunas', 'x-item-title': 'label',
        items: {
          type: 'object', required: ['id', 'label'], additionalProperties: false,
          properties: {
            id: { type: 'string', description: 'Identificador único da coluna' },
            label: { type: 'string', description: 'Nome da coluna' },
            limit: { type: 'number', description: 'Limite de WIP (cartões simultâneos); destaca quando excedido' },
            tone: { ...tone, description: 'Cor da coluna' },
          },
        },
      },
      cards: {
        type: 'array', maxItems: 120, 'x-label': 'Cartões', 'x-item-title': 'title',
        items: {
          type: 'object', required: ['id', 'column', 'title'], additionalProperties: false,
          properties: {
            id: { type: 'string', description: 'Identificador único do cartão' },
            column: { type: 'string', 'x-ref': 'columns[].id', description: 'Coluna onde o cartão está' },
            title: { type: 'string', description: 'Título do cartão' },
            tags: { type: 'array', maxItems: 6, items: { type: 'string' }, 'x-label': 'Etiquetas', description: 'Etiquetas curtas' },
            owner: { type: 'string', description: 'Responsável (nome; as iniciais aparecem no avatar)' },
            tone: { ...tone, description: 'Cor da faixa lateral do cartão' },
            blocked: { type: 'boolean', description: 'Cartão bloqueado' },
          },
        },
      },
    },
  },
  unique: ['columns[].id', 'cards[].id'],
  refs: [{ from: 'cards[].column', to: 'columns[].id' }],
  empty: (title = 'Sprint 14 — migração para a nuvem') => ({
    kind: 'kanban', title,
    columns: [
      { id: 'backlog', label: 'Backlog', tone: 'neutral' },
      { id: 'fazendo', label: 'Em andamento', limit: 3, tone: 'info' },
      { id: 'revisao', label: 'Revisão', limit: 2, tone: 'purple' },
      { id: 'feito', label: 'Concluído', tone: 'success' },
    ],
    cards: [
      { id: 'c1', column: 'backlog', title: 'Inventariar aplicações com AWS Transform', tags: ['descoberta'], owner: 'Ana Souza' },
      { id: 'c2', column: 'backlog', title: 'Definir estratégia 7R por sistema', tags: ['arquitetura'], owner: 'Bruno Lima' },
      { id: 'c3', column: 'backlog', title: 'Plano de rollback do banco legado', tags: ['dados', 'risco'], tone: 'warn' },
      { id: 'c4', column: 'fazendo', title: 'Landing zone com AWS Control Tower', tags: ['governança'], owner: 'Carla Dias', tone: 'accent' },
      { id: 'c5', column: 'fazendo', title: 'Replicar Oracle para Amazon Aurora com AWS DMS', tags: ['dados'], owner: 'Diego Reis', blocked: true },
      { id: 'c6', column: 'fazendo', title: 'Pipeline CI/CD para contêineres', tags: ['devops'], owner: 'Elisa Prado' },
      { id: 'c7', column: 'fazendo', title: 'Assistente GenAI no Amazon Bedrock para o service desk', tags: ['genai', 'piloto'], owner: 'Fábio Nunes', tone: 'purple' },
      { id: 'c8', column: 'revisao', title: 'Políticas de SCP por unidade organizacional', tags: ['segurança'], owner: 'Gabriela Melo' },
      { id: 'c9', column: 'feito', title: 'Conexão AWS Direct Connect com o datacenter', tags: ['rede'], owner: 'Heitor Alves', tone: 'success' },
      { id: 'c10', column: 'feito', title: 'Contas e acesso via IAM Identity Center', tags: ['identidade'], owner: 'Ana Souza' },
    ],
  }),
}

export default spec
