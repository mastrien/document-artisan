import { ListBulletStyle, ListEnumStyle, TemplateConfig } from '../../src/types/template';
import { CaptionPattern } from '../docx/bodyPatterns';
import { DocxAnalysis } from '../docx/analyzeDocx';
import { clamp } from '../docx/units';

type Modules = TemplateConfig['modules'];

function bulletStyleOf(levelText: string | undefined): ListBulletStyle {
  if (!levelText) return 'disc';
  if (/^[-–—]$/.test(levelText)) return 'dash';
  if (/[→➔➢]|/.test(levelText)) return 'arrow';
  return /[▪■]|/.test(levelText) ? 'square' : 'disc';
}

function enumStyleOf(format: string | undefined): ListEnumStyle {
  if (format === 'lowerLetter' || format === 'upperLetter') return 'alphaParen';
  return format === 'lowerRoman' || format === 'upperRoman' ? 'romanParen' : 'arabic';
}

function captionSettings(caption: CaptionPattern, sizeFallback: number, textColor: string) {
  return {
    captionPrefix: caption.prefix,
    captionSeparator: caption.separator,
    captionPosition: caption.position,
    captionFontSizePt: caption.run.sizePt ?? sizeFallback,
    captionColor: caption.run.color ?? textColor,
    captionLabelBold: caption.run.bold ?? false,
  };
}

export function mapModules(
  analysis: DocxAnalysis,
  base: Modules,
  typography: TemplateConfig['typography']
): Modules {
  const { figureCaption, tableCaption, table, list, quote, footnote } = analysis;
  const smallSize = Math.max(8, typography.baseFontSizePt - 1);

  return {
    ...base,
    images: {
      ...base.images,
      enabled: analysis.hasImages || Boolean(figureCaption),
      showSourceLine: false,
      ...(figureCaption
        ? {
            ...captionSettings(figureCaption, smallSize, typography.textColor),
            captionAlign: figureCaption.align ?? 'left',
            captionItalic: figureCaption.run.italic ?? false,
          }
        : {}),
    },
    tables: {
      ...base.tables,
      enabled: Boolean(table || tableCaption),
      showSourceLine: false,
      style: table?.style ?? base.tables.style,
      headerTint: Boolean(table?.headerFill),
      headerBgColor: table?.headerFill ?? base.tables.headerBgColor,
      headerTextColor: typography.textColor,
      ...(tableCaption
        ? {
            ...captionSettings(tableCaption, smallSize, typography.textColor),
            captionAlign:
              tableCaption.align === 'center' || tableCaption.align === 'right'
                ? tableCaption.align
                : ('left' as const),
          }
        : {}),
    },
    citations: { ...base.citations, enabled: false },
    dialogues: { ...base.dialogues, enabled: false },
    code: { ...base.code, enabled: false },
    callouts: { ...base.callouts, enabled: false },
    math: { ...base.math, enabled: analysis.hasMath, numberedEquations: false, theoremBoxes: false },
    hyperref: { enabled: true, coloredLinks: false },
    lists: {
      ...base.lists,
      enabled: Boolean(list),
      bulletStyle: bulletStyleOf(list?.bullet?.levelText),
      enumStyle: enumStyleOf(list?.ordered?.format),
      leftMarginMm: clamp((list?.bullet ?? list?.ordered)?.leftIndentMm ?? 8, 4, 30),
    },
    longQuotes: {
      ...base.longQuotes,
      enabled: Boolean(quote),
      indentLeftMm: quote?.paragraph.leftIndentMm ?? base.longQuotes.indentLeftMm,
      fontSizePt: quote?.run.sizePt ?? smallSize,
      lineSpacing: quote?.paragraph.lineSpacing ?? 1,
      italic: quote?.run.italic ?? false,
      leftBorder: Boolean(quote?.paragraph.borderLeft),
    },
    footnotes: {
      ...base.footnotes,
      enabled: Boolean(footnote),
      fontSizePt: footnote?.run.sizePt ?? smallSize,
      lineSpacing: footnote?.paragraph.lineSpacing ?? 1,
    },
  };
}
