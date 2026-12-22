// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: journey (user journey / story map) ───
// Stages (columns, left→right) with step cards, an emotion curve across the
// steps (-2 very negative … +2 very positive) and pain / opportunity chips.
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
const str = (description: string): JsonSchema => ({ type: 'string', description })

export interface JourneyPersona {
  id: string;
  label: string;
}
export interface JourneyStage {
  id: string;
  label: string;
}
export interface JourneyStep {
  id: string;
  stage: string;
  label: string;
  actor?: string;
  emotion?: -2 | -1 | 0 | 1 | 2;
  pains?: string[];
  opportunities?: string[];
}
/** A `kind: 'journey'` document (title/subtitle/kind from TypedDocBase). */
export interface JourneyDoc extends TypedDocBase {
  personas?: JourneyPersona[];
  stages: JourneyStage[];
  steps: JourneyStep[];
}

const spec: TypedDiagramSpec<JourneyDoc> = {
  kind: 'journey',
  label: 'Jornada / story map',
  description: 'Jornada do usuário em etapas, com passos, curva de emoção, dores e oportunidades.',
  category: 'business',
  schema: {
    type: 'object',
    required: ['stages', 'steps'],
    additionalProperties: false,
    properties: {
      personas: {
        type: 'array', maxItems: 6, 'x-label': 'Personas', 'x-item-title': 'label',
        description: 'Personas (opcional). Um passo pode citar a persona no campo "ator" pelo id.',
        items: {
          type: 'object', required: ['id', 'label'], additionalProperties: false,
          properties: { id: str('Identificador'), label: str('Nome da persona') },
        },
      },
      stages: {
        type: 'array', minItems: 1, maxItems: 10, 'x-label': 'Etapas', 'x-item-title': 'label',
        description: 'Fases da jornada, da esquerda para a direita',
        items: {
          type: 'object', required: ['id', 'label'], additionalProperties: false,
          properties: { id: str('Identificador'), label: str('Nome da etapa') },
        },
      },
      steps: {
        type: 'array', minItems: 1, maxItems: 30, 'x-label': 'Passos', 'x-item-title': 'label',
        items: {
          type: 'object', required: ['id', 'stage', 'label'], additionalProperties: false,
          properties: {
            id: str('Identificador'),
            stage: { type: 'string', 'x-ref': 'stages[].id', description: 'Etapa a que o passo pertence' },
            label: { type: 'string', 'x-multiline': true, description: 'O que o usuário faz' },
            actor: str('Quem executa (texto livre ou id de uma persona)'),
            emotion: { type: 'integer', enum: [-2, -1, 0, 1, 2], description: 'Emoção: -2 (muito negativa) a 2 (muito positiva)' },
            pains: { type: 'array', maxItems: 6, items: { type: 'string' }, 'x-label': 'Dores', description: 'Dores / atritos neste passo' },
            opportunities: { type: 'array', maxItems: 6, items: { type: 'string' }, 'x-label': 'Oportunidades', description: 'Oportunidades de melhoria' },
          },
        },
      },
    },
  },
  unique: ['stages[].id', 'steps[].id', 'personas[].id'],
  refs: [{ from: 'steps[].stage', to: 'stages[].id' }],
  empty: (title = 'Jornada do cidadão: solicitar benefício online') => ({
    kind: 'journey', title,
    personas: [{ id: 'cid', label: 'Cidadã (Maria, 62 anos)' }, { id: 'srv', label: 'Servidor do órgão' }],
    stages: [
      { id: 'desc', label: 'Descobrir' },
      { id: 'acesso', label: 'Acessar' },
      { id: 'pedido', label: 'Solicitar' },
      { id: 'analise', label: 'Análise' },
      { id: 'result', label: 'Resultado' },
    ],
    steps: [
      { id: 's1', stage: 'desc', label: 'Pergunta ao assistente virtual se tem direito', actor: 'cid', emotion: 0, opportunities: ['Assistente com IA generativa (Amazon Bedrock)'] },
      { id: 's2', stage: 'acesso', label: 'Faz login com a conta gov.br', actor: 'cid', emotion: -1, pains: ['Esqueceu a senha'], opportunities: ['Recuperação guiada'] },
      { id: 's3', stage: 'pedido', label: 'Preenche o requerimento', actor: 'cid', emotion: -1, pains: ['Formulário longo'], opportunities: ['Pré-preenchimento com dados do CNIS'] },
      { id: 's4', stage: 'pedido', label: 'Envia documentos pelo celular', actor: 'cid', emotion: -2, pains: ['Foto recusada', 'Não sabe qual documento'], opportunities: ['Validação com Amazon Textract'] },
      { id: 's5', stage: 'analise', label: 'Acompanha o andamento', actor: 'cid', emotion: -1, pains: ['Sem previsão de prazo'], opportunities: ['Notificação proativa por SMS'] },
      { id: 's6', stage: 'analise', label: 'Analisa e decide o pedido', actor: 'srv', emotion: 1, opportunities: ['Resumo do processo por IA'] },
      { id: 's7', stage: 'result', label: 'Recebe a concessão e o 1º pagamento', actor: 'cid', emotion: 2 },
    ],
  }),
}

export default spec
