// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0
// A small strict XML parser for the tests (no dependency): elements, attributes,
// text ignored. Throws on unbalanced tags, raw '<' in attributes, bad entities.
export interface XmlEl { name: string; attrs: Record<string, string>; children: XmlEl[] }

const ENTITY = /&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g;
function decode(s: string, where: string): string {
  if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(s)) throw new Error(`bad entity in ${where}: ${s.slice(0, 60)}`);
  return s.replace(ENTITY, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[e]
    ?? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
}

export function parseXml(xml: string): XmlEl {
  const root: XmlEl = { name: '#doc', attrs: {}, children: [] };
  const stack = [root];
  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) { decode(xml.slice(i), 'text'); break; }
    decode(xml.slice(i, lt), 'text');
    if (xml.startsWith('<?', lt)) { i = xml.indexOf('?>', lt) + 2; continue; }
    if (xml.startsWith('<!--', lt)) { i = xml.indexOf('-->', lt) + 3; continue; }
    const gt = xml.indexOf('>', lt);
    if (gt < 0) throw new Error('unterminated tag');
    const tag = xml.slice(lt + 1, gt);
    if (tag.startsWith('/')) {
      const name = tag.slice(1).trim();
      const top = stack.pop();
      if (!top || top.name !== name) throw new Error(`mismatched </${name}> (open: ${top?.name})`);
    } else {
      const selfClose = tag.endsWith('/');
      const body = selfClose ? tag.slice(0, -1) : tag;
      const m = body.match(/^([A-Za-z_][\w.:-]*)([\s\S]*)$/);
      if (!m) throw new Error(`bad tag <${tag.slice(0, 40)}>`);
      const attrs: Record<string, string> = {};
      const rest = m[2].replace(/\s+([\w.:-]+)="([^"]*)"/g, (_, k: string, v: string) => {
        if (v.includes('<')) throw new Error(`raw '<' in ${k}`);
        if (k in attrs) throw new Error(`duplicate attribute ${k}`);
        attrs[k] = decode(v, `@${k}`);
        return '';
      });
      if (rest.trim()) throw new Error(`bad attributes in <${m[1]}>: ${rest.trim().slice(0, 40)}`);
      const el: XmlEl = { name: m[1], attrs, children: [] };
      stack[stack.length - 1].children.push(el);
      if (!selfClose) stack.push(el);
    }
    i = gt + 1;
  }
  if (stack.length !== 1) throw new Error(`unclosed <${stack[stack.length - 1].name}>`);
  if (root.children.length !== 1) throw new Error('expected one root element');
  return root.children[0];
}

/** Every element named `name`, depth-first. */
export function findAll(el: XmlEl, name: string): XmlEl[] {
  const out: XmlEl[] = [];
  const walk = (e: XmlEl) => { if (e.name === name) out.push(e); e.children.forEach(walk); };
  walk(el);
  return out;
}

/** The drawn mxCells (vertices and edges) of a .drawio string, all pages. */
export const drawioCells = (xml: string): XmlEl[] => findAll(parseXml(xml), 'mxCell').filter(c => c.attrs.vertex || c.attrs.edge);
