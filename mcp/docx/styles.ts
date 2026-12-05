import { DocxPackage } from './docxPackage';
import {
  ParagraphProps,
  readHexColor,
  readParagraphProps,
  readRunProps,
  RunProps,
  ThemeInfo,
} from './properties';
import { attrOf, childOf, childrenOf, descendantsOf, XmlElement } from './xmlTree';

export interface StyleDefinition {
  id: string;
  /** Canonical English name ("heading 1", "caption"), which Word keeps in localized files. */
  name: string;
  paragraph: ParagraphProps;
  run: RunProps;
}

export interface StyleSheet {
  theme: ThemeInfo;
  defaultRun: RunProps;
  defaultParagraphStyleId?: string;
  resolve(styleId: string | undefined): StyleDefinition;
  findByName(name: string): StyleDefinition | undefined;
}

async function readTheme(docx: DocxPackage): Promise<ThemeInfo> {
  const root = await docx.readXml('word/theme/theme1.xml');
  const latinFont = (name: string) =>
    attrOf(childOf(descendantsOf(root, name)[0], 'a:latin'), 'typeface') || undefined;
  const colors: Record<string, string> = {};
  for (const entry of descendantsOf(root, 'a:clrScheme')[0]?.children ?? []) {
    const value = entry.children[0];
    const hex = readHexColor(attrOf(value, 'val')) ?? readHexColor(attrOf(value, 'lastClr'));
    if (hex) colors[entry.name.replace('a:', '')] = hex;
  }
  return { majorFont: latinFont('a:majorFont'), minorFont: latinFont('a:minorFont'), colors };
}

export async function readStyleSheet(docx: DocxPackage): Promise<StyleSheet> {
  const theme = await readTheme(docx);
  const root = await docx.readXml('word/styles.xml');
  const defaults = childOf(root, 'w:docDefaults');
  const defaultRun = readRunProps(childOf(childOf(defaults, 'w:rPrDefault'), 'w:rPr'), theme);
  const defaultParagraph = readParagraphProps(
    childOf(childOf(defaults, 'w:pPrDefault'), 'w:pPr')
  );

  const raw = new Map<string, XmlElement>();
  let defaultParagraphStyleId: string | undefined;
  for (const style of childrenOf(root, 'w:style')) {
    const id = attrOf(style, 'w:styleId');
    if (!id) continue;
    raw.set(id, style);
    if (attrOf(style, 'w:type') === 'paragraph' && attrOf(style, 'w:default') === '1') {
      defaultParagraphStyleId = id;
    }
  }

  const nameOf = (id: string) =>
    (attrOf(childOf(raw.get(id), 'w:name'), 'w:val') ?? id).toLowerCase();

  const resolve = (styleId: string | undefined): StyleDefinition => {
    const chain: XmlElement[] = [];
    const seen = new Set<string>();
    let current = styleId ?? defaultParagraphStyleId;
    while (current && raw.has(current) && !seen.has(current)) {
      seen.add(current);
      const style = raw.get(current)!;
      chain.unshift(style);
      current = attrOf(childOf(style, 'w:basedOn'), 'w:val');
    }
    let paragraph: ParagraphProps = { ...defaultParagraph };
    let run: RunProps = { ...defaultRun };
    for (const style of chain) {
      paragraph = { ...paragraph, ...readParagraphProps(childOf(style, 'w:pPr')) };
      run = { ...run, ...readRunProps(childOf(style, 'w:rPr'), theme) };
    }
    const id = styleId ?? defaultParagraphStyleId ?? '';
    return { id, name: nameOf(id), paragraph, run };
  };

  const findByName = (name: string) => {
    const id = [...raw.keys()].find((key) => nameOf(key) === name);
    return id ? resolve(id) : undefined;
  };

  return { theme, defaultRun, defaultParagraphStyleId, resolve, findByName };
}
