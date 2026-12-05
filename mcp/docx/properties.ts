import { TextAlign } from '../../src/types/template';
import { twipsToMm, twipsToPt, round } from './units';
import { attrOf, childOf, childrenOf, numberAttr, toggleOf, XmlElement } from './xmlTree';

export interface ThemeInfo {
  majorFont?: string;
  minorFont?: string;
  colors: Record<string, string>;
}

export interface RunProps {
  font?: string;
  sizePt?: number;
  bold?: boolean;
  italic?: boolean;
  caps?: boolean;
  smallCaps?: boolean;
  color?: string;
  letterSpacingPt?: number;
  language?: string;
}

export interface BorderProps {
  widthPt: number;
  color?: string;
}

export type TabAlignment = 'left' | 'center' | 'right';

export interface ParagraphProps {
  align?: TextAlign;
  tabStops?: { position: number; align: TabAlignment }[];
  lineSpacing?: number;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  firstLineIndentMm?: number;
  leftIndentMm?: number;
  outlineLevel?: number;
  numberingId?: string;
  numberingLevel?: number;
  borderTop?: BorderProps;
  borderBottom?: BorderProps;
  borderLeft?: BorderProps;
  fill?: string;
  autoHyphenationOff?: boolean;
}

export function readHexColor(raw: string | undefined): string | undefined {
  return raw && /^[0-9a-f]{6}$/i.test(raw) ? `#${raw.toLowerCase()}` : undefined;
}

const THEME_COLOR_ALIASES: Record<string, string> = {
  text1: 'dk1',
  text2: 'dk2',
  background1: 'lt1',
  background2: 'lt2',
  dark1: 'dk1',
  dark2: 'dk2',
  light1: 'lt1',
  light2: 'lt2',
  hyperlink: 'hlink',
};

function readColor(element: XmlElement | undefined, theme: ThemeInfo): string | undefined {
  if (!element) return undefined;
  const direct = readHexColor(attrOf(element, 'w:val'));
  if (direct) return direct;
  const themeName = attrOf(element, 'w:themeColor');
  return themeName ? theme.colors[THEME_COLOR_ALIASES[themeName] ?? themeName] : undefined;
}

function readFont(fonts: XmlElement | undefined, theme: ThemeInfo): string | undefined {
  if (!fonts) return undefined;
  const themed = attrOf(fonts, 'w:asciiTheme') ?? attrOf(fonts, 'w:hAnsiTheme');
  if (themed) return themed.startsWith('major') ? theme.majorFont : theme.minorFont;
  return attrOf(fonts, 'w:ascii') ?? attrOf(fonts, 'w:hAnsi');
}

/** Drops undefined keys so that spreading property layers never erases inherited values. */
export function defined<T extends object>(props: T): T {
  return Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined)
  ) as T;
}

export function readRunProps(rPr: XmlElement | undefined, theme: ThemeInfo): RunProps {
  const halfPoints = numberAttr(childOf(rPr, 'w:sz'), 'w:val');
  const spacing = numberAttr(childOf(rPr, 'w:spacing'), 'w:val');
  return defined<RunProps>({
    font: readFont(childOf(rPr, 'w:rFonts'), theme),
    sizePt: halfPoints === undefined ? undefined : halfPoints / 2,
    bold: toggleOf(rPr, 'w:b'),
    italic: toggleOf(rPr, 'w:i'),
    caps: toggleOf(rPr, 'w:caps'),
    smallCaps: toggleOf(rPr, 'w:smallCaps'),
    color: readColor(childOf(rPr, 'w:color'), theme),
    letterSpacingPt: spacing === undefined ? undefined : twipsToPt(spacing),
    language: attrOf(childOf(rPr, 'w:lang'), 'w:val'),
  });
}

const ALIGNMENTS: Record<string, TextAlign> = {
  left: 'left',
  start: 'left',
  center: 'center',
  right: 'right',
  end: 'right',
  both: 'justify',
  distribute: 'justify',
};

export function readBorder(border: XmlElement | undefined): BorderProps | undefined {
  const style = attrOf(border, 'w:val');
  if (!border || style === 'nil' || style === 'none') return undefined;
  return {
    widthPt: round((numberAttr(border, 'w:sz') ?? 4) / 8, 2),
    color: readHexColor(attrOf(border, 'w:color')),
  };
}

function readTabStops(tabs: XmlElement | undefined): ParagraphProps['tabStops'] {
  const stops = childrenOf(tabs, 'w:tab')
    .filter((tab) => attrOf(tab, 'w:val') !== 'clear')
    .map((tab) => {
      const kind = attrOf(tab, 'w:val');
      const align: TabAlignment =
        kind === 'center' ? 'center' : kind === 'right' || kind === 'end' ? 'right' : 'left';
      return { position: numberAttr(tab, 'w:pos') ?? 0, align };
    })
    .sort((a, b) => a.position - b.position);
  return stops.length > 0 ? stops : undefined;
}

export function readParagraphProps(pPr: XmlElement | undefined): ParagraphProps {
  const spacing = childOf(pPr, 'w:spacing');
  const indent = childOf(pPr, 'w:ind');
  const borders = childOf(pPr, 'w:pBdr');
  const numbering = childOf(pPr, 'w:numPr');
  const line = numberAttr(spacing, 'w:line');
  const lineRule = attrOf(spacing, 'w:lineRule') ?? 'auto';
  const before = numberAttr(spacing, 'w:before');
  const after = numberAttr(spacing, 'w:after');
  const firstLine = numberAttr(indent, 'w:firstLine');
  const left = numberAttr(indent, 'w:left') ?? numberAttr(indent, 'w:start');

  return defined<ParagraphProps>({
    align: ALIGNMENTS[attrOf(childOf(pPr, 'w:jc'), 'w:val') ?? ''],
    tabStops: readTabStops(childOf(pPr, 'w:tabs')),
    // "auto" line spacing is expressed in 240ths of a line; exact heights are not a multiplier.
    lineSpacing: line === undefined || lineRule !== 'auto' ? undefined : round(line / 240, 2),
    spaceBeforePt: before === undefined ? undefined : twipsToPt(before),
    spaceAfterPt: after === undefined ? undefined : twipsToPt(after),
    firstLineIndentMm: firstLine === undefined ? undefined : twipsToMm(firstLine),
    leftIndentMm: left === undefined ? undefined : twipsToMm(left),
    outlineLevel: numberAttr(childOf(pPr, 'w:outlineLvl'), 'w:val'),
    numberingId: attrOf(childOf(numbering, 'w:numId'), 'w:val'),
    numberingLevel: numberAttr(childOf(numbering, 'w:ilvl'), 'w:val'),
    borderTop: readBorder(childOf(borders, 'w:top')),
    borderBottom: readBorder(childOf(borders, 'w:bottom')),
    borderLeft: readBorder(childOf(borders, 'w:left')),
    fill: readHexColor(attrOf(childOf(pPr, 'w:shd'), 'w:fill')),
    autoHyphenationOff: toggleOf(pPr, 'w:suppressAutoHyphens'),
  });
}
