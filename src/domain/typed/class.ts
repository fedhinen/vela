// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// ─── Typed diagram: class (UML class diagram) ───
// Three-compartment class boxes (name/stereotype, attributes, methods) and UML
// relationships with the standard arrowheads. Layout via dagre (TB).
// Direction conventions:
//   inheritance / realization: from = subclass/implementation → to = parent/interface (hollow triangle at `to`)
//   aggregation / composition: from = whole → to = part (diamond at `from`)
//   association / dependency:  from → to (open arrow at `to`; dependency dashed)
import type { JsonSchema } from '#domain/shared/json-schema.ts'
import type { TypedDiagramSpec, TypedDocBase } from './validate.ts'
const relType: JsonSchema = { type: 'string', enum: ['inheritance', 'realization', 'association', 'aggregation', 'composition', 'dependency'] }

export interface ClassClass {
  id: string;
  name: string;
  stereotype?: string;
  attributes?: string[];
  methods?: string[];
}
export interface ClassRelation {
  from: string;
  to: string;
  type: "inheritance" | "realization" | "association" | "aggregation" | "composition" | "dependency";
  label?: string;
  fromMult?: string;
  toMult?: string;
}
/** A `kind: 'class'` document (title/subtitle/kind from TypedDocBase). */
export interface ClassDoc extends TypedDocBase {
  classes: ClassClass[];
  relations?: ClassRelation[];
}

const spec: TypedDiagramSpec<ClassDoc> = {
  kind: 'class',
  label: 'Classes UML',
  description: 'Diagrama de classes UML: atributos, métodos, estereótipos e relações (herança, realização, composição…).',
  category: 'software',
  schema: {
    type: 'object',
    required: ['classes'],
    additionalProperties: false,
    properties: {
      classes: {
        type: 'array', minItems: 1, maxItems: 40, 'x-label': 'Classes', 'x-item-title': 'name',
        items: {
          type: 'object', required: ['id', 'name'], additionalProperties: false,
          properties: {
            id: { type: 'string', description: 'Identificador único da classe' },
            name: { type: 'string', description: 'Nome da classe' },
            stereotype: { type: 'string', description: 'Estereótipo (ex.: interface, abstract, enum, service)' },
            attributes: { type: 'array', maxItems: 30, items: { type: 'string' }, 'x-label': 'Atributos', description: 'Um por linha, ex.: "+ id: string"' },
            methods: { type: 'array', maxItems: 30, items: { type: 'string' }, 'x-label': 'Métodos', description: 'Um por linha, ex.: "+ executar(entrada): Resultado"' },
          },
        },
      },
      relations: {
        type: 'array', maxItems: 80, 'x-label': 'Relações', 'x-item-title': 'label',
        items: {
          type: 'object', required: ['from', 'to', 'type'], additionalProperties: false,
          properties: {
            from: { type: 'string', 'x-ref': 'classes[].id', description: 'Herança/realização: a subclasse. Agregação/composição: o todo. Demais: a origem.' },
            to: { type: 'string', 'x-ref': 'classes[].id', description: 'Herança/realização: a superclasse/interface. Agregação/composição: a parte. Demais: o destino.' },
            type: { ...relType, description: 'Tipo da relação UML' },
            label: { type: 'string', description: 'Rótulo da relação' },
            fromMult: { type: 'string', description: 'Multiplicidade na origem (ex.: 1, 0..*)' },
            toMult: { type: 'string', description: 'Multiplicidade no destino (ex.: 1..*)' },
          },
        },
      },
    },
  },
  unique: ['classes[].id'],
  refs: [
    { from: 'relations[].from', to: 'classes[].id' },
    { from: 'relations[].to', to: 'classes[].id' },
  ],
  empty: (title = 'Agente com uso de ferramentas (tool use)') => ({
    kind: 'class', title,
    classes: [
      { id: 'agente', name: 'Agente', attributes: ['- modelo: string', '- maxIteracoes: int'], methods: ['+ executar(pedido: string): Resposta', '- planejar(contexto): Passo[]'] },
      { id: 'ferramenta', name: 'Ferramenta', stereotype: 'interface', methods: ['+ nome(): string', '+ esquema(): JSONSchema', '+ invocar(args): Resultado'] },
      { id: 'memoria', name: 'Memoria', attributes: ['- janelaTokens: int'], methods: ['+ lembrar(msg: Mensagem)', '+ recuperar(k: int): Mensagem[]'] },
      { id: 'mensagem', name: 'Mensagem', attributes: ['+ papel: Papel', '+ conteudo: string'] },
      { id: 'consultaBase', name: 'ConsultaBaseConhecimento', attributes: ['- kbId: string'], methods: ['+ invocar(args): Resultado'] },
      { id: 'abrirChamado', name: 'AbrirChamado', attributes: ['- fila: string'], methods: ['+ invocar(args): Resultado'] },
      { id: 'bedrock', name: 'ClienteBedrock', stereotype: 'service', methods: ['+ converse(msgs, tools): Resposta'] },
    ],
    relations: [
      { from: 'agente', to: 'ferramenta', type: 'aggregation', fromMult: '1', toMult: '0..*', label: 'usa' },
      { from: 'agente', to: 'memoria', type: 'composition', fromMult: '1', toMult: '1' },
      { from: 'memoria', to: 'mensagem', type: 'composition', toMult: '0..*' },
      { from: 'consultaBase', to: 'ferramenta', type: 'realization' },
      { from: 'abrirChamado', to: 'ferramenta', type: 'realization' },
      { from: 'agente', to: 'bedrock', type: 'dependency', label: 'chama' },
    ],
  }),
}

export default spec
