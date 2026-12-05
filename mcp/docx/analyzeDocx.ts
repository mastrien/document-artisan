import { DocumentLanguage } from '../../src/types/template';
import {
  CaptionPattern,
  headingLevelOf,
  isBodyText,
  isQuote,
  isSubtitleStyle,
  isTitleStyle,
  readCaptionPatterns,
  readTablePattern,
  summarizeParagraphs,
  TablePattern,
  TextPattern,
} from './bodyPatterns';
import { DocxPackage, openDocxPackage } from './docxPackage';
import { HeaderFooterBand, readHeaderFooterBand } from './headerFooter';
import { NumberingLevel, NumberingLookup, readNumbering } from './numbering';
import { PageLayout, readPageLayout } from './pageLayout';
import { Paragraph, readBodyParagraphs } from './paragraphs';
import { readHexColor } from './properties';
import { readStyleSheet, StyleDefinition, StyleSheet } from './styles';
import { dominant } from './units';
import { attrOf, childOf, childrenOf, descendantsOf, parseXml, toggleOf, XmlElement } from './xmlTree';

export interface HeadingPattern extends TextPattern {
  numbering?: NumberingLevel;
}

export interface DocxAnalysis {
  layout: PageLayout;
  language: DocumentLanguage;
  hyphenation: boolean;
  metadata: { title: string; subtitle: string; author: string; institution: string; date: string };
  body?: TextPattern;
  headings: [HeadingPattern?, HeadingPattern?, HeadingPattern?];
  title?: TextPattern;
  accentColor?: string;
  pageColor?: string;
  header?: HeaderFooterBand;
  footer?: HeaderFooterBand;
  firstHeader?: HeaderFooterBand;
  firstFooter?: HeaderFooterBand;
  figureCaption?: CaptionPattern;
  tableCaption?: CaptionPattern;
  table?: TablePattern;
  list?: { bullet?: NumberingLevel; ordered?: NumberingLevel };
  quote?: TextPattern;
  footnote?: TextPattern;
  hasImages: boolean;
  hasMath: boolean;
  hasToc: boolean;
  mentionsAdvisor: boolean;
  fontsUsed: string[];
  warnings: string[];
}

function patternFromStyle(style: StyleDefinition | undefined): TextPattern | undefined {
  return style ? { run: style.run, paragraph: style.paragraph, samples: 0 } : undefined;
}

function readHeading(
  paragraphs: Paragraph[],
  level: 1 | 2 | 3,
  styles: StyleSheet,
  numbering: NumberingLookup
): HeadingPattern | undefined {
  const used = paragraphs.filter((p) => headingLevelOf(p) === level && p.text.trim());
  const pattern =
    summarizeParagraphs(used) ?? patternFromStyle(styles.findByName(`heading ${level}`));
  if (!pattern) return undefined;
  const { numberingId, numberingLevel } = pattern.paragraph;
  return {
    ...pattern,
    numbering:
      numberingId && numberingId !== '0'
        ? numbering(numberingId, numberingLevel ?? level - 1)
        : undefined,
  };
}

function readLists(paragraphs: Paragraph[], numbering: NumberingLookup) {
  const levels = paragraphs
    .filter((p) => headingLevelOf(p) === undefined && p.props.numberingId)
    .map((p) => numbering(p.props.numberingId!, p.props.numberingLevel ?? 0))
    .filter((level): level is NumberingLevel => Boolean(level));
  if (levels.length === 0) return undefined;
  return {
    bullet: levels.find((level) => level.format === 'bullet'),
    ordered: levels.find((level) => level.format !== 'bullet' && level.format !== 'none'),
  };
}

function detectLanguage(raw: string | undefined): DocumentLanguage {
  if (!raw || /^pt/i.test(raw)) return 'brazilian';
  return /^es/i.test(raw) ? 'spanish' : 'english';
}

async function readMetadata(docx: DocxPackage, paragraphs: Paragraph[]) {
  const core = await docx.readXml('docProps/core.xml');
  const app = await docx.readXml('docProps/app.xml');
  const value = (root: XmlElement | undefined, name: string) =>
    childOf(root, name)?.text.trim() ?? '';
  const textOf = (matches: (p: Paragraph) => boolean) =>
    paragraphs.find((p) => matches(p) && p.text.trim())?.text.trim() ?? '';
  return {
    title: textOf(isTitleStyle) || value(core, 'dc:title'),
    subtitle: textOf(isSubtitleStyle) || value(core, 'dc:subject'),
    author: value(core, 'dc:creator'),
    institution: value(app, 'Company'),
    date: (value(core, 'dcterms:modified') || value(core, 'dcterms:created')).slice(0, 4),
  };
}

async function readFootnotePattern(docx: DocxPackage, styles: StyleSheet) {
  const root = await docx.readXml('word/footnotes.xml');
  // Word always ships separator footnotes; only the others were written by the author.
  const real = childrenOf(root, 'w:footnote').filter((f) => !attrOf(f, 'w:type'));
  if (real.length === 0) return undefined;
  const paragraphs = real.flatMap((f) => readBodyParagraphs(f, styles)).filter((p) => p.text.trim());
  return summarizeParagraphs(paragraphs) ?? patternFromStyle(styles.findByName('footnote text'));
}

export async function analyzeDocx(bytes: Uint8Array): Promise<DocxAnalysis> {
  const docx = await openDocxPackage(bytes);
  const documentXml = await docx.readBytes('word/document.xml');
  const root = parseXml(new TextDecoder().decode(documentXml));
  const body = childOf(root, 'w:body');
  if (!body) throw new Error('word/document.xml has no body.');

  const warnings: string[] = [];
  const styles = await readStyleSheet(docx);
  const numbering = await readNumbering(docx);
  const settings = await docx.readXml('word/settings.xml');
  const paragraphs = readBodyParagraphs(body, styles);
  const layout = readPageLayout(body, settings, warnings);
  const relationships = await docx.relationshipsOf('word/document.xml');
  const band = (id: string | undefined) => readHeaderFooterBand(docx, relationships, id, styles);

  const bodyPattern = summarizeParagraphs(paragraphs.filter(isBodyText));
  if (!bodyPattern) warnings.push('No body text found; body typography comes from the styles.');
  const headings: DocxAnalysis['headings'] = [
    readHeading(paragraphs, 1, styles, numbering),
    readHeading(paragraphs, 2, styles, numbering),
    readHeading(paragraphs, 3, styles, numbering),
  ];
  const captions = readCaptionPatterns(body, paragraphs);
  const stylesXml = await docx.readXml('word/styles.xml');
  const tableStyleBorders = (styleId: string) =>
    childOf(
      childOf(
        childrenOf(stylesXml, 'w:style').find((s) => attrOf(s, 'w:styleId') === styleId),
        'w:tblPr'
      ),
      'w:tblBorders'
    );

  const allText = descendantsOf(body, 'w:t').map((t) => t.text).join(' ');
  const instructions = [
    ...descendantsOf(body, 'w:instrText').map((i) => i.text),
    ...descendantsOf(body, 'w:fldSimple').map((f) => attrOf(f, 'w:instr') ?? ''),
  ];
  const galleries = descendantsOf(body, 'w:docPartGallery').map((g) => attrOf(g, 'w:val') ?? '');

  const fontsUsed = [
    ...new Set(
      [bodyPattern, ...headings].flatMap((p) => (p?.run.font ? [p.run.font] : []))
    ),
  ];
  if ((await docx.readBytes('word/fonts/font1.odttf')) !== undefined) {
    warnings.push('The document embeds fonts; they are not extracted. Install them or upload them in the app.');
  }

  return {
    layout,
    language: detectLanguage(bodyPattern?.run.language ?? styles.defaultRun.language),
    hyphenation: toggleOf(settings, 'w:autoHyphenation') === true,
    metadata: await readMetadata(docx, paragraphs),
    body: bodyPattern ?? patternFromStyle(styles.resolve(undefined)),
    headings,
    title:
      summarizeParagraphs(paragraphs.filter((p) => isTitleStyle(p) && p.text.trim())) ??
      patternFromStyle(styles.findByName('title')),
    accentColor: headings[0]?.run.color ?? styles.theme.colors.accent1,
    pageColor: readHexColor(attrOf(childOf(root, 'w:background'), 'w:color')),
    header: await band(layout.headerParts.default),
    footer: await band(layout.footerParts.default),
    firstHeader: layout.differentFirstPage ? await band(layout.headerParts.first) : undefined,
    firstFooter: layout.differentFirstPage ? await band(layout.footerParts.first) : undefined,
    figureCaption: captions.figure,
    tableCaption: captions.table,
    table: readTablePattern(body, tableStyleBorders),
    list: readLists(paragraphs, numbering),
    quote: summarizeParagraphs(paragraphs.filter(isQuote)),
    footnote: await readFootnotePattern(docx, styles),
    hasImages: descendantsOf(body, 'a:blip').length > 0,
    hasMath: descendantsOf(body, 'm:oMath').length > 0,
    hasToc:
      instructions.some((i) => i.trim().startsWith('TOC')) ||
      galleries.includes('Table of Contents'),
    mentionsAdvisor: /orientador[a]?\s*:/i.test(allText),
    fontsUsed: fontsUsed.length > 0 ? fontsUsed : [dominant([{ value: styles.defaultRun.font, weight: 1 }]) ?? 'Times New Roman'],
    warnings,
  };
}
