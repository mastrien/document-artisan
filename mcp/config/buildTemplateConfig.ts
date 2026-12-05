import { createSingleAuthor, DEFAULT_FRONT_MATTER, PRESETS } from '../../src/data/presets';
import { sanitizeSlug } from '../../src/engine/latexGenerator';
import { TemplateConfig } from '../../src/types/template';
import { analyzeDocx, DocxAnalysis } from '../docx/analyzeDocx';
import { openDocxPackage } from '../docx/docxPackage';
import { ExtractedAsset, mapHeaderFooter } from './mapHeaderFooter';
import { mapModules } from './mapModules';
import { mapNumbering, mapTypography } from './mapTypography';

export type PaperDocumentType = 'article' | 'monograph' | 'report' | 'book';

const BASE_PRESET_IDS: Record<PaperDocumentType, string> = {
  article: 'abnt-article',
  monograph: 'abnt-monograph',
  report: 'technical-report',
  book: 'editorial-book',
};

export interface GeneratedTemplate {
  config: TemplateConfig;
  assets: ExtractedAsset[];
  warnings: string[];
}

export function suggestDocumentType(analysis: DocxAnalysis): PaperDocumentType {
  if (analysis.mentionsAdvisor) return 'monograph';
  return analysis.hasToc ? 'report' : 'article';
}

export function slugFromName(name: string): string {
  return sanitizeSlug(name.normalize('NFD').replace(/\p{M}/gu, ''));
}

// Front matter defaults carry sample people and prose; a generated template must start blank.
function mapFrontMatter(type: PaperDocumentType, base: TemplateConfig): TemplateConfig['frontMatter'] {
  const fm = structuredClone(type === 'monograph' ? base.frontMatter : DEFAULT_FRONT_MATTER);
  return {
    ...fm,
    coverPage: { ...fm.coverPage, course: '', city: '' },
    titleSheet: { ...fm.titleSheet, natureNote: '', advisorName: '', coadvisorName: '' },
    abstractBlock: {
      ...fm.abstractBlock,
      enabled: false,
      text: '',
      keywords: '',
      englishText: '',
      englishKeywords: '',
    },
  };
}

export async function buildTemplateFromDocx(
  bytes: Uint8Array,
  options: { slug: string; documentType?: PaperDocumentType }
): Promise<GeneratedTemplate> {
  const analysis = await analyzeDocx(bytes);
  const type = options.documentType ?? suggestDocumentType(analysis);
  const base = structuredClone(PRESETS.find((p) => p.id === BASE_PRESET_IDS[type])!.config);
  const slug = slugFromName(options.slug);
  const warnings = [...analysis.warnings];
  const { layout, metadata } = analysis;

  const typography = mapTypography(analysis, base.typography, warnings);
  const { headerFooter, assets } = await mapHeaderFooter(
    await openDocxPackage(bytes),
    analysis,
    base.headerFooter,
    slug,
    warnings
  );

  const config: TemplateConfig = {
    ...base,
    templateSlug: slug,
    documentType: type,
    engine: 'xelatex',
    documentLanguage: analysis.language,
    metadata: {
      title: metadata.title,
      subtitle: metadata.subtitle,
      author: metadata.author,
      authorEmail: '',
      authors: createSingleAuthor(metadata.author, '', metadata.institution),
      institution: metadata.institution,
      department: '',
      location: '',
      documentCode: '',
      date: metadata.date,
    },
    page: {
      ...base.page,
      size: layout.size,
      customWidthMm: Math.min(layout.widthMm, layout.heightMm),
      customHeightMm: Math.max(layout.widthMm, layout.heightMm),
      orientation: layout.orientation,
      twoside: type === 'book' || layout.twoside,
      unit: 'mm',
      margins: { ...layout.marginsMm, linked: false },
      pageFrame: { ...base.page.pageFrame, enabled: false },
    },
    columns: {
      ...base.columns,
      count: layout.columns.count,
      mode: layout.columns.count === 3 ? 'multicol' : 'native',
      gapMm: layout.columns.gapMm,
      ruleWidthPt: layout.columns.separator ? 0.4 : 0,
    },
    typography,
    customFonts: [],
    headerFooter,
    numbering: mapNumbering(analysis, base.numbering),
    frontMatter: mapFrontMatter(type, base),
    modules: mapModules(analysis, base.modules, typography),
    exportOptions: { includeClass: true, includeStyle: true, contentMode: 'example' },
  };

  return { config, assets, warnings };
}
