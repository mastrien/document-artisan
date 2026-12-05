import { CaptionSeparator, TableStyle, TextAlign } from '../../src/types/template';
import { Paragraph } from './paragraphs';
import { ParagraphProps, readBorder, readHexColor, RunProps } from './properties';
import { dominant } from './units';
import { attrOf, childOf, childrenOf, descendantsOf, XmlElement } from './xmlTree';

export interface TextPattern {
  run: RunProps;
  paragraph: ParagraphProps;
  samples: number;
}

export interface CaptionPattern {
  prefix: string;
  separator: CaptionSeparator;
  align?: TextAlign;
  run: RunProps;
  position: 'top' | 'bottom';
}

export interface TablePattern {
  style: TableStyle;
  headerFill?: string;
}

/** Most frequent value of each property, weighted by the amount of text that carries it. */
export function summarizeParagraphs(paragraphs: Paragraph[]): TextPattern | undefined {
  if (paragraphs.length === 0) return undefined;
  const pick = <T extends object>(source: (p: Paragraph) => T): T => {
    const keys = new Set(paragraphs.flatMap((p) => Object.keys(source(p))));
    return Object.fromEntries(
      [...keys].map((key) => [
        key,
        dominant(
          paragraphs.map((p) => ({
            value: (source(p) as Record<string, unknown>)[key] ?? null,
            weight: Math.max(1, p.text.length),
          }))
        ) ?? undefined,
      ])
    ) as T;
  };
  const strip = <T extends object>(value: T) =>
    Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined)) as T;
  return {
    run: strip(pick<RunProps>((p) => p.run)),
    paragraph: strip(pick<ParagraphProps>((p) => p.props)),
    samples: paragraphs.length,
  };
}

export function headingLevelOf(paragraph: Paragraph): 1 | 2 | 3 | undefined {
  const named = /^(?:heading|t[ií]tulo) ?([1-3])$/.exec(paragraph.styleName)?.[1];
  const outline = paragraph.props.outlineLevel;
  const level = named ? Number(named) : outline !== undefined ? outline + 1 : undefined;
  return level === 1 || level === 2 || level === 3 ? level : undefined;
}

export function isTitleStyle(paragraph: Paragraph): boolean {
  return paragraph.styleName === 'title';
}

export function isSubtitleStyle(paragraph: Paragraph): boolean {
  return paragraph.styleName === 'subtitle';
}

export function isCaption(paragraph: Paragraph): boolean {
  return /^(caption|legenda)$/.test(paragraph.styleName);
}

export function isQuote(paragraph: Paragraph): boolean {
  return /quote|cita[cç][aã]o/.test(paragraph.styleName) && (paragraph.props.leftIndentMm ?? 0) >= 10;
}

export function isBodyText(paragraph: Paragraph): boolean {
  return (
    paragraph.text.trim().length > 0 &&
    headingLevelOf(paragraph) === undefined &&
    paragraph.props.numberingId === undefined &&
    !isTitleStyle(paragraph) &&
    !isSubtitleStyle(paragraph) &&
    !isCaption(paragraph) &&
    !isQuote(paragraph) &&
    !/^(toc|sum[aá]rio|footnote|header|footer)/.test(paragraph.styleName)
  );
}

const SEPARATORS: Record<string, CaptionSeparator> = {
  ':': 'colon',
  '-': 'endash',
  '–': 'endash',
  '—': 'emdash',
  '.': 'period',
};

/** Reads captions such as "Figura 1 – Texto"; the number is usually a SEQ field. */
export function readCaptionPatterns(body: XmlElement, paragraphs: Paragraph[]) {
  const blocks = body.children.filter((node) => node.name === 'w:p' || node.name === 'w:tbl');
  const captions: { kind: 'figure' | 'table'; pattern: CaptionPattern }[] = [];
  let paragraphIndex = 0;
  const blockParagraphs = blocks.map((node) => (node.name === 'w:p' ? paragraphIndex++ : -1));
  const topLevel = paragraphs.slice(0, paragraphIndex);

  blocks.forEach((node, index) => {
    if (node.name !== 'w:p') return;
    const paragraph = topLevel[blockParagraphs[index]];
    if (!paragraph || !isCaption(paragraph)) return;
    const match = /^\s*(\p{L}+)\s*\d*\s*([:\-–—.])/u.exec(paragraph.text);
    if (!match) return;
    const kind = /^tab|^quad/i.test(match[1]) ? 'table' : 'figure';
    const isObject = (neighbor: XmlElement | undefined) =>
      kind === 'table'
        ? neighbor?.name === 'w:tbl'
        : descendantsOf(neighbor, 'w:drawing').length > 0;
    captions.push({
      kind,
      pattern: {
        prefix: match[1],
        separator: SEPARATORS[match[2]],
        align: paragraph.props.align,
        run: paragraph.run,
        // A caption followed by its object sits on top of it.
        position: isObject(blocks[index + 1]) ? 'top' : 'bottom',
      },
    });
  });

  return {
    figure: captions.find((c) => c.kind === 'figure')?.pattern,
    table: captions.find((c) => c.kind === 'table')?.pattern,
  };
}

export function readTablePattern(
  body: XmlElement,
  styleBorders: (styleId: string) => XmlElement | undefined
): TablePattern | undefined {
  const table = descendantsOf(body, 'w:tbl')[0];
  if (!table) return undefined;
  const properties = childOf(table, 'w:tblPr');
  const styleId = attrOf(childOf(properties, 'w:tblStyle'), 'w:val');
  const borders =
    childOf(properties, 'w:tblBorders') ?? (styleId ? styleBorders(styleId) : undefined);
  const has = (side: string) => readBorder(childOf(borders, side)) !== undefined;
  const firstRow = childrenOf(table, 'w:tr')[0];
  const headerFill = descendantsOf(firstRow, 'w:shd')
    .map((shading) => readHexColor(attrOf(shading, 'w:fill')))
    .find((fill) => fill && fill !== '#ffffff');

  let style: TableStyle = 'booktabs';
  if (has('w:insideV') || has('w:left')) style = 'grid';
  else if (has('w:insideH')) style = 'horizontal';
  return { style, headerFill };
}
