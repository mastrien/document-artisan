import { XMLParser } from 'fast-xml-parser';

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  text: string;
}

// Order matters in WordprocessingML (text, tabs and fields interleave), hence preserveOrder.
const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
});

type OrderedNode = Record<string, unknown>;

function toElements(nodes: OrderedNode[]): { children: XmlElement[]; text: string } {
  const children: XmlElement[] = [];
  let text = '';
  for (const node of nodes) {
    if ('#text' in node) {
      text += String(node['#text']);
      continue;
    }
    const name = Object.keys(node).find((key) => key !== ':@');
    if (!name || name.startsWith('?')) continue;
    const inner = toElements((node[name] as OrderedNode[]) ?? []);
    // Word stores text boxes twice; the fallback copy would duplicate their text.
    if (name === 'mc:AlternateContent' && inner.children.some((c) => c.name === 'mc:Choice')) {
      inner.children = inner.children.filter((c) => c.name !== 'mc:Fallback');
    }
    children.push({ name, attrs: (node[':@'] as Record<string, string>) ?? {}, ...inner });
  }
  return { children, text };
}

export function parseXml(source: string): XmlElement {
  // OOXML never declares a DTD; refusing it rules out entity-expansion payloads.
  if (/<!DOCTYPE/i.test(source)) {
    throw new Error('XML with a DOCTYPE declaration is not accepted.');
  }
  const { children } = toElements(parser.parse(source) as OrderedNode[]);
  return children[0] ?? { name: '', attrs: {}, children: [], text: '' };
}

export function childOf(element: XmlElement | undefined, name: string): XmlElement | undefined {
  return element?.children.find((child) => child.name === name);
}

export function childrenOf(element: XmlElement | undefined, name: string): XmlElement[] {
  return element?.children.filter((child) => child.name === name) ?? [];
}

export function descendantsOf(element: XmlElement | undefined, name: string): XmlElement[] {
  if (!element) return [];
  return element.children.flatMap((child) => [
    ...(child.name === name ? [child] : []),
    ...descendantsOf(child, name),
  ]);
}

export function attrOf(element: XmlElement | undefined, name: string): string | undefined {
  return element?.attrs[name];
}

export function numberAttr(element: XmlElement | undefined, name: string): number | undefined {
  const raw = element?.attrs[name];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** OOXML toggle properties: present means on, unless w:val says otherwise. */
export function toggleOf(parent: XmlElement | undefined, name: string): boolean | undefined {
  const element = childOf(parent, name);
  if (!element) return undefined;
  const value = element.attrs['w:val'];
  return value === undefined || !['0', 'false', 'off', 'none'].includes(value);
}
