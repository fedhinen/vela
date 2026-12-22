// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: gantt ───
// Project schedule: tasks with ISO dates (start + end, or start + durationDays),
// optional sections, progress, milestones and finish→start dependencies.
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
import type { DiagramTone } from '#domain/shared/tones.ts'
const tone: JsonSchema = { type: 'string', enum: ['accent', 'info', 'success', 'warn', 'danger', 'neutral', 'purple', 'teal', 'pink'], description: 'Cor da barra (padrão: cor da seção)' }
const isoDate: JsonSchema = { type: 'string', description: 'Data ISO AAAA-MM-DD' }

export interface GanttSection {
  id: string;
  label: string;
}
export interface GanttTask {
  id: string;
  label: string;
  section?: string;
  start: string;
  end?: string;
  durationDays?: number;
  dependsOn?: string[];
  progress?: number;
  milestone?: boolean;
  tone?: DiagramTone;
}
/** A `kind: 'gantt'` document (title/subtitle/kind from TypedDocBase). */
export interface GanttDoc extends TypedDocBase {
  today?: string;
  sections?: GanttSection[];
  tasks: GanttTask[];
}

const spec: TypedDiagramSpec<GanttDoc> = {
  kind: 'gantt',
  label: 'Gantt',
  description: 'Cronograma de tarefas com datas, seções, progresso, marcos e dependências.',
  category: 'planning',
  schema: {
    type: 'object',
    required: ['tasks'],
    additionalProperties: false,
    properties: {
      today: { ...isoDate, 'x-label': 'Hoje', description: 'Data de referência (linha "hoje"), AAAA-MM-DD — opcional' },
      sections: {
        type: 'array', maxItems: 20, 'x-label': 'Seções', 'x-item-title': 'label',
        description: 'Agrupamentos de tarefas (fases, frentes)',
        items: {
          type: 'object', required: ['id', 'label'], additionalProperties: false,
          properties: { id: { type: 'string' }, label: { type: 'string', description: 'Nome da seção' } },
        },
      },
      tasks: {
        type: 'array', minItems: 1, maxItems: 80, 'x-label': 'Tarefas', 'x-item-title': 'label',
        items: {
          type: 'object', required: ['id', 'label', 'start'], additionalProperties: false,
          properties: {
            id: { type: 'string' },
            label: { type: 'string', description: 'Nome da tarefa' },
            section: { type: 'string', 'x-ref': 'sections[].id', description: 'Seção da tarefa' },
            start: { ...isoDate, description: 'Início (AAAA-MM-DD)' },
            end: { ...isoDate, description: 'Fim inclusivo (AAAA-MM-DD) — ou use durationDays' },
            durationDays: { type: 'number', description: 'Duração em dias corridos (se não houver "end")' },
            dependsOn: { type: 'array', items: { type: 'string', 'x-ref': 'tasks[].id' }, description: 'Tarefas que precisam terminar antes (fim → início)' },
            progress: { type: 'number', description: 'Percentual concluído, 0 a 100' },
            milestone: { type: 'boolean', description: 'Marco (losango na data de início)' },
            tone,
          },
        },
      },
    },
  },
  unique: ['sections[].id', 'tasks[].id'],
  refs: [
    { from: 'tasks[].section', to: 'sections[].id' },
    { from: 'tasks[].dependsOn[]', to: 'tasks[].id' },
  ],
  empty: (title = 'Migração para a AWS — onda 1') => ({
    kind: 'gantt', title, today: '2026-03-16',
    sections: [
      { id: 'pre', label: 'Preparação' },
      { id: 'mig', label: 'Migração' },
      { id: 'ops', label: 'Operação' },
    ],
    tasks: [
      { id: 'disc', label: 'Descoberta e inventário', section: 'pre', start: '2026-01-05', end: '2026-01-30', progress: 100 },
      { id: 'lz', label: 'Landing zone (Control Tower)', section: 'pre', start: '2026-01-19', durationDays: 28, dependsOn: ['disc'], progress: 100 },
      { id: 'kick', label: 'Aprovação do plano de ondas', section: 'pre', start: '2026-02-16', milestone: true, dependsOn: ['lz'] },
      { id: 'db', label: 'Bancos para Amazon Aurora (DMS)', section: 'mig', start: '2026-02-16', end: '2026-03-27', dependsOn: ['kick'], progress: 70 },
      { id: 'app', label: 'Servidores de aplicação (MGN)', section: 'mig', start: '2026-03-02', end: '2026-04-10', dependsOn: ['kick'], progress: 40 },
      { id: 'test', label: 'Testes de desempenho', section: 'mig', start: '2026-04-06', end: '2026-04-24', dependsOn: ['db', 'app'], progress: 0, tone: 'warn' },
      { id: 'cut', label: 'Virada (cutover)', section: 'ops', start: '2026-04-27', milestone: true, dependsOn: ['test'], tone: 'danger' },
      { id: 'hyper', label: 'Operação assistida', section: 'ops', start: '2026-04-27', durationDays: 21, dependsOn: ['cut'], tone: 'success' },
    ],
  }),
}

export default spec
