import { DocxPackage } from './docxPackage';
import { twipsToMm } from './units';
import { attrOf, childOf, childrenOf, numberAttr, XmlElement } from './xmlTree';

export interface NumberingLevel {
  format: string;
  levelText: string;
  leftIndentMm?: number;
}

export type NumberingLookup = (numberingId: string, level: number) => NumberingLevel | undefined;

export async function readNumbering(docx: DocxPackage): Promise<NumberingLookup> {
  const root = await docx.readXml('word/numbering.xml');
  const abstracts = new Map<string, XmlElement>(
    childrenOf(root, 'w:abstractNum').map((a) => [attrOf(a, 'w:abstractNumId') ?? '', a])
  );
  const instances = new Map<string, string>(
    childrenOf(root, 'w:num').map((n) => [
      attrOf(n, 'w:numId') ?? '',
      attrOf(childOf(n, 'w:abstractNumId'), 'w:val') ?? '',
    ])
  );

  return (numberingId, level) => {
    const abstract = abstracts.get(instances.get(numberingId) ?? '');
    const definition = childrenOf(abstract, 'w:lvl').find(
      (l) => numberAttr(l, 'w:ilvl') === level
    );
    if (!definition) return undefined;
    const indent = numberAttr(childOf(childOf(definition, 'w:pPr'), 'w:ind'), 'w:left');
    return {
      format: attrOf(childOf(definition, 'w:numFmt'), 'w:val') ?? 'decimal',
      levelText: attrOf(childOf(definition, 'w:lvlText'), 'w:val') ?? '',
      leftIndentMm: indent === undefined ? undefined : twipsToMm(indent),
    };
  };
}
