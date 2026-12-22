// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: tree ───
// Hierarchy / org chart. Flat node list where each node points at its parent;
// exactly one node has no parent (the root). Top-down (TB) or left-right (LR).
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
import type { DiagramTone } from '#domain/shared/tones.ts'
const tone: JsonSchema = { type: 'string', enum: ['accent', 'info', 'success', 'warn', 'danger', 'neutral', 'purple', 'teal', 'pink'], description: 'Cor do nó (padrão: cor do ramo)' }

export interface TreeNode {
  id: string;
  label: string;
  sub?: string;
  parent?: string;
  tone?: DiagramTone;
}
/** A `kind: 'tree'` document (title/subtitle/kind from TypedDocBase). */
export interface TreeDoc extends TypedDocBase {
  direction?: "TB" | "LR";
  compactLeaves?: boolean;
  nodes: TreeNode[];
}

const spec: TypedDiagramSpec<TreeDoc> = {
  kind: 'tree',
  label: 'Árvore / organograma',
  description: 'Hierarquia de nós (organograma, decomposição, taxonomia) com um único nó raiz.',
  category: 'structure',
  schema: {
    type: 'object',
    required: ['nodes'],
    additionalProperties: false,
    properties: {
      direction: { type: 'string', enum: ['TB', 'LR'], 'x-label': 'Direção', description: 'TB: de cima para baixo (padrão); LR: da esquerda para a direita' },
      compactLeaves: { type: 'boolean', 'x-label': 'Folhas empilhadas', description: 'Em TB, empilha verticalmente as folhas de um mesmo pai (4 ou mais) para economizar largura. Padrão: sim' },
      nodes: {
        type: 'array', minItems: 1, maxItems: 120, 'x-label': 'Nós', 'x-item-title': 'label',
        description: 'Exatamente um nó sem pai (a raiz)',
        items: {
          type: 'object', required: ['id', 'label'], additionalProperties: false,
          properties: {
            id: { type: 'string' },
            label: { type: 'string', description: 'Texto principal' },
            sub: { type: 'string', description: 'Linha secundária (cargo, responsável, detalhe)' },
            parent: { type: 'string', 'x-ref': 'nodes[].id', description: 'Nó pai (vazio = raiz)' },
            tone,
          },
        },
      },
    },
  },
  unique: ['nodes[].id'],
  refs: [{ from: 'nodes[].parent', to: 'nodes[].id' }],
  empty: (title = 'Centro de Excelência em Nuvem (CCoE)') => ({
    kind: 'tree', title, direction: 'TB',
    nodes: [
      { id: 'ccoe', label: 'CCoE', sub: 'Diretoria de TI', tone: 'accent' },
      { id: 'plat', label: 'Plataforma', sub: 'Landing zone e contas', parent: 'ccoe' },
      { id: 'sec', label: 'Segurança', sub: 'Identidade e conformidade', parent: 'ccoe' },
      { id: 'finops', label: 'FinOps', sub: 'Custos e orçamento', parent: 'ccoe' },
      { id: 'ia', label: 'IA generativa', sub: 'Amazon Bedrock', parent: 'ccoe' },
      { id: 'net', label: 'Redes', sub: 'Transit Gateway', parent: 'plat' },
      { id: 'iac', label: 'IaC e esteiras', sub: 'CDK e Terraform', parent: 'plat' },
      { id: 'iam', label: 'IAM Identity Center', parent: 'sec' },
      { id: 'det', label: 'Detecção', sub: 'Amazon GuardDuty', parent: 'sec' },
      { id: 'tag', label: 'Etiquetagem', sub: 'Showback por área', parent: 'finops' },
      { id: 'rag', label: 'RAG e agentes', sub: 'Bases de conhecimento', parent: 'ia' },
      { id: 'gov', label: 'IA responsável', sub: 'Guardrails', parent: 'ia' },
    ],
  }),
}

export default spec
