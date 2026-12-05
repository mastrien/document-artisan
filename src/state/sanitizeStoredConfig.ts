import { DEFAULT_CONFIG } from '../data/presets';
import { TemplateConfig } from '../types/template';

// Shared by the app (stored/imported JSON) and the MCP server, so it must stay DOM-free.
export function sanitizeStoredConfig(parsed: Partial<TemplateConfig>): TemplateConfig {
  const def = DEFAULT_CONFIG;
  const mergedAuthor = parsed.metadata?.author ?? def.metadata.author;
  const mergedInstitution = parsed.metadata?.institution ?? def.metadata.institution;
  const mergedEmail = parsed.metadata?.authorEmail ?? def.metadata.authorEmail;
  const parsedAuthors = parsed.metadata?.authors;
  const normalizedAuthors =
    Array.isArray(parsedAuthors) && parsedAuthors.length > 0
      ? parsedAuthors
      : [{ name: mergedAuthor, email: mergedEmail, institution: mergedInstitution, role: '' }];

  return {
    ...def,
    ...parsed,
    metadata: { ...def.metadata, ...parsed.metadata, authors: normalizedAuthors },
    page: {
      ...def.page,
      ...parsed.page,
      margins: { ...def.page.margins, ...parsed.page?.margins },
      pageFrame: { ...def.page.pageFrame, ...parsed.page?.pageFrame },
    },
    columns: { ...def.columns, ...parsed.columns },
    typography: {
      ...def.typography,
      ...parsed.typography,
      titleBlock: {
        ...def.typography.titleBlock,
        ...parsed.typography?.titleBlock,
        metaAlignment:
          parsed.typography?.titleBlock?.metaAlignment ??
          parsed.typography?.titleBlock?.alignment ??
          def.typography.titleBlock.metaAlignment,
        box: { ...def.typography.titleBlock.box, ...parsed.typography?.titleBlock?.box },
      },
      headings: {
        h1: {
          ...def.typography.headings.h1,
          ...parsed.typography?.headings?.h1,
          box: { ...def.typography.headings.h1.box, ...parsed.typography?.headings?.h1?.box },
        },
        h2: {
          ...def.typography.headings.h2,
          ...parsed.typography?.headings?.h2,
          box: { ...def.typography.headings.h2.box, ...parsed.typography?.headings?.h2?.box },
        },
        h3: {
          ...def.typography.headings.h3,
          ...parsed.typography?.headings?.h3,
          box: { ...def.typography.headings.h3.box, ...parsed.typography?.headings?.h3?.box },
        },
      },
    },
    headerFooter: {
      ...def.headerFooter,
      ...parsed.headerFooter,
      headerLogo: {
        ...def.headerFooter.headerLogo,
        ...parsed.headerFooter?.headerLogo,
        buffer: undefined,
        dataUrl: undefined,
      },
      footerLogo: {
        ...def.headerFooter.footerLogo,
        ...parsed.headerFooter?.footerLogo,
        buffer: undefined,
        dataUrl: undefined,
      },
      firstPage: {
        ...def.headerFooter.firstPage,
        ...parsed.headerFooter?.firstPage,
      },
      firstPageMode:
        parsed.headerFooter?.firstPageMode ??
        (parsed.headerFooter?.suppressFirstPage === false ? 'same' : def.headerFooter.firstPageMode),
    },
    numbering: { ...def.numbering, ...parsed.numbering },
    frontMatter: {
      ...def.frontMatter,
      ...parsed.frontMatter,
      coverPage: { ...def.frontMatter.coverPage, ...parsed.frontMatter?.coverPage },
      titleSheet: { ...def.frontMatter.titleSheet, ...parsed.frontMatter?.titleSheet },
      abstractBlock: { ...def.frontMatter.abstractBlock, ...parsed.frontMatter?.abstractBlock },
    },
    modules: {
      images: { ...def.modules.images, ...parsed.modules?.images },
      tables: { ...def.modules.tables, ...parsed.modules?.tables },
      citations: { ...def.modules.citations, ...parsed.modules?.citations },
      dialogues: { ...def.modules.dialogues, ...parsed.modules?.dialogues },
      math: { ...def.modules.math, ...parsed.modules?.math },
      code: { ...def.modules.code, ...parsed.modules?.code },
      hyperref: { ...def.modules.hyperref, ...parsed.modules?.hyperref },
      callouts: { ...def.modules.callouts, ...parsed.modules?.callouts },
      longQuotes: { ...def.modules.longQuotes, ...parsed.modules?.longQuotes },
      lists: { ...def.modules.lists, ...parsed.modules?.lists },
      footnotes: { ...def.modules.footnotes, ...parsed.modules?.footnotes },
    },
    exportOptions: { ...def.exportOptions, ...parsed.exportOptions },
    // Binary buffers cannot be persisted into localStorage
    customFonts: [],
  };
}
