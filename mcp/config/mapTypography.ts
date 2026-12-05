import { HeadingLevelStyle, TemplateConfig, TextAlign, SimpleAlign } from '../../src/types/template';
import { DocxAnalysis, HeadingPattern } from '../docx/analyzeDocx';
import { clamp, round } from '../docx/units';

// Word leaves these unset to mean "automatic".
const AUTOMATIC_TEXT_COLOR = '#000000';
const DEFAULT_BODY_SIZE_PT = 11;
const SAFE_FONT_NAME = /^[\p{L}\p{N} ._-]{1,64}$/u;
const WINDOWS_FONTS = ['Times New Roman', 'Courier New', 'Arial', 'Calibri', 'Cambria', 'Georgia'];

// Office downloads these on demand; a TeX engine cannot find them on a normal Windows install.
const CLOUD_ONLY_FONTS: Record<string, string> = {
  Aptos: 'Calibri',
  'Aptos Display': 'Calibri',
  'Aptos Narrow': 'Arial',
  'Aptos Serif': 'Cambria',
  'Aptos Mono': 'Courier New',
};

function addOnce(warnings: string[], note: string): void {
  if (!warnings.includes(note)) warnings.push(note);
}

/** Font names go verbatim into \setmainfont, so anything unusual in the DOCX is rejected. */
export function fontIdFor(name: string | undefined, fallbackId: string, warnings: string[]): string {
  if (!name) return fallbackId;
  if (!SAFE_FONT_NAME.test(name)) {
    warnings.push('A font name with unsupported characters was ignored.');
    return fallbackId;
  }
  const substitute = CLOUD_ONLY_FONTS[name];
  if (substitute) {
    addOnce(warnings, `Font "${name}" is only available inside Office; replaced with "${substitute}".`);
    return `system:${substitute}`;
  }
  if (!WINDOWS_FONTS.includes(name)) {
    addOnce(warnings, `Font "${name}" is not a standard Windows font; XeLaTeX needs it installed (or uploaded in the app).`);
  }
  return `system:${name}`;
}

function simpleAlign(align: TextAlign | undefined): SimpleAlign {
  return align === 'center' || align === 'right' ? align : 'left';
}

function transformOf(caps?: boolean, smallCaps?: boolean): HeadingLevelStyle['transform'] {
  if (caps) return 'uppercase';
  return smallCaps ? 'smallcaps' : 'none';
}

function numberSeparatorOf(levelText: string | undefined): HeadingLevelStyle['numberSeparator'] {
  if (!levelText) return 'space';
  if (/[-–—]\s*$/.test(levelText)) return 'dash';
  return /\.\s*$/.test(levelText) ? 'dot' : 'space';
}

function mapHeading(
  pattern: HeadingPattern | undefined,
  base: HeadingLevelStyle,
  textColor: string
): HeadingLevelStyle {
  if (!pattern) return base;
  const { run, paragraph, numbering } = pattern;
  const decoration: HeadingLevelStyle['decoration'] = paragraph.fill
    ? 'box'
    : paragraph.borderLeft
      ? 'leftBar'
      : paragraph.borderBottom
        ? 'bottomRule'
        : 'none';
  const border = paragraph.borderLeft ?? paragraph.borderBottom ?? paragraph.borderTop;
  return {
    ...base,
    fontSizePt: run.sizePt ?? base.fontSizePt,
    bold: run.bold ?? false,
    italic: run.italic ?? false,
    transform: transformOf(run.caps, run.smallCaps),
    alignment: simpleAlign(paragraph.align),
    color: run.color ?? textColor,
    spaceBeforePt: paragraph.spaceBeforePt ?? 0,
    spaceAfterPt: paragraph.spaceAfterPt ?? 0,
    decoration,
    numberSeparator: numberSeparatorOf(numbering?.levelText),
    box: paragraph.fill
      ? {
          ...base.box,
          bgColor: paragraph.fill,
          borderColor: border?.color ?? paragraph.fill,
          borderWidthPt: border?.widthPt ?? 0,
          borderLeftOnly: Boolean(paragraph.borderLeft),
        }
      : base.box,
  };
}

export function mapTypography(
  analysis: DocxAnalysis,
  base: TemplateConfig['typography'],
  warnings: string[]
): TemplateConfig['typography'] {
  const body = analysis.body;
  const sizePt = body?.run.sizePt ?? DEFAULT_BODY_SIZE_PT;
  const textColor = body?.run.color ?? AUTOMATIC_TEXT_COLOR;
  const bodyFontId = fontIdFor(body?.run.font, 'system:Times New Roman', warnings);
  const [h1, h2, h3] = analysis.headings;
  const headingFontId = fontIdFor(h1?.run.font, bodyFontId, warnings);
  const title = analysis.title;

  return {
    ...base,
    bodyFontId,
    titleFontId: fontIdFor(title?.run.font, headingFontId, warnings),
    headingFontId,
    headerFooterFontId: fontIdFor(analysis.header?.run.font ?? analysis.footer?.run.font, bodyFontId, warnings),
    captionFontId: fontIdFor(analysis.figureCaption?.run.font, bodyFontId, warnings),
    monoFontId: 'system:Courier New',
    baseFontSizePt: sizePt,
    alignment: body?.paragraph.align ?? 'left',
    lineSpacing: clamp(body?.paragraph.lineSpacing ?? 1, 0.8, 3),
    letterSpacingEm: round((body?.run.letterSpacingPt ?? 0) / sizePt, 3),
    headingLetterSpacingEm: round((h1?.run.letterSpacingPt ?? 0) / (h1?.run.sizePt ?? sizePt), 3),
    paragraphIndentMm: Math.max(0, body?.paragraph.firstLineIndentMm ?? 0),
    paragraphSkipPt: body?.paragraph.spaceAfterPt ?? 0,
    hyphenation: analysis.hyphenation && !body?.paragraph.autoHyphenationOff,
    textColor,
    accentColor: analysis.accentColor ?? textColor,
    pageBgColor: analysis.pageColor ?? '#ffffff',
    titleBlock: {
      ...base.titleBlock,
      fontSizePt: title?.run.sizePt ?? base.titleBlock.fontSizePt,
      weight: title?.run.bold ? '700' : '400',
      italic: title?.run.italic ?? false,
      transform: transformOf(title?.run.caps, title?.run.smallCaps),
      alignment: simpleAlign(title?.paragraph.align),
      metaAlignment: simpleAlign(title?.paragraph.align),
      color: title?.run.color ?? textColor,
      dividerWidthPt: title?.paragraph.borderBottom?.widthPt ?? 0,
      dividerColor: title?.paragraph.borderBottom?.color ?? base.titleBlock.dividerColor,
      box: { ...base.titleBlock.box, enabled: false },
    },
    headings: {
      h1: mapHeading(h1, base.headings.h1, textColor),
      h2: mapHeading(h2, base.headings.h2, textColor),
      h3: mapHeading(h3, base.headings.h3, textColor),
    },
  };
}

export function mapNumbering(
  analysis: DocxAnalysis,
  base: TemplateConfig['numbering']
): TemplateConfig['numbering'] {
  const numbered = analysis.headings.map((h) => Boolean(h?.numbering && h.numbering.format !== 'none'));
  const sectionDepth = (numbered.lastIndexOf(true) + 1) as 0 | 1 | 2 | 3;
  const topFormat = analysis.headings[0]?.numbering?.format;
  return {
    ...base,
    pageStyle: 'arabic',
    sectionDepth,
    sectionStyle: topFormat === 'upperRoman' ? 'roman' : 'arabic',
    includeToc: analysis.hasToc,
  };
}
