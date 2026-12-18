import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../data/presets';
import { TemplateConfig } from '../../types/template';
import { buildClassFile, buildMainTex, buildStyleFile } from '../latexGenerator';

function bookConfig(patch: (config: TemplateConfig) => void = () => {}): TemplateConfig {
  const preset = PRESETS.find((p) => p.id === 'editorial-book')!;
  const config = structuredClone(preset.config);
  patch(config);
  return config;
}

function mainTex(config: TemplateConfig): string {
  return buildMainTex(config, 'class', config.exportOptions.contentMode);
}

function plainStyleBlocks(cls: string): string[] {
  return cls.match(/\\fancypagestyle\{plain\}\{%\n[\s\S]*?\n\}/g) ?? [];
}

describe('latexGenerator — book mode', () => {
  it('limits the book preset to fonts installed with Windows', () => {
    const preset = PRESETS.find((p) => p.id === 'editorial-book')!;
    const fontIds = Object.entries(preset.config.typography)
      .filter(([key]) => key.endsWith('FontId'))
      .map(([, id]) => id as string);
    const native = ['Times New Roman', 'Courier New', 'Arial', 'Calibri', 'Cambria'];
    expect(fontIds).toHaveLength(6);
    expect(fontIds.filter((id) => !native.some((name) => id === `system:${name}`))).toEqual([]);
  });

  it('states oneside explicitly, because the book class is two-sided by default', () => {
    expect(buildClassFile(bookConfig())).toContain('\\LoadClass[11pt, a5paper, twoside]{book}');

    const single = bookConfig((c) => {
      c.page.twoside = false;
    });
    expect(buildClassFile(single)).toContain('\\LoadClass[11pt, a5paper, oneside]{book}');
    expect(buildMainTex(single, 'style', 'example')).toContain(
      '\\documentclass[11pt, a5paper, oneside]{book}'
    );
  });

  it('maps H1/H2/H3 to chapter, section and subsection in both formats', () => {
    const config = bookConfig();
    for (const output of [buildClassFile(config), buildStyleFile(config)]) {
      expect(output).toMatch(/\\titleformat\{\\chapter\}\{[^\n]*\\color\{artisanH1\}/);
      expect(output).toMatch(/\\titleformat\{\\section\}\{[^\n]*\\color\{artisanH2\}/);
      expect(output).toMatch(/\\titleformat\{\\subsection\}\{[^\n]*\\color\{artisanH3\}/);
      expect(output).toContain('\\thechapter~\\textendash{}');
      expect(output).not.toMatch(/^[^%\n]*\\usepackage/m);
    }
  });

  it('shifts numbering depths down by one level and renumbers chapters in roman', () => {
    const cls = buildClassFile(
      bookConfig((c) => {
        c.numbering.sectionDepth = 2;
        c.numbering.tocDepth = 3;
        c.numbering.sectionStyle = 'roman';
      })
    );
    expect(cls).toContain('\\setcounter{secnumdepth}{1}');
    expect(cls).toContain('\\setcounter{tocdepth}{2}');
    expect(cls).toContain('\\renewcommand{\\thechapter}{\\Roman{chapter}}');

    const unnumbered = buildClassFile(
      bookConfig((c) => {
        c.numbering.sectionStyle = 'none';
      })
    );
    expect(unnumbered).toContain('\\setcounter{secnumdepth}{-1}');
  });

  it('keeps the running footer on chapter openings and blanks inserted versos', () => {
    const cls = buildClassFile(bookConfig());
    const [plain] = plainStyleBlocks(cls);
    expect(plain).toContain('\\fancyfoot[C]');
    expect(plain).not.toContain('\\fancyhead[');
    // The preset hides the first page only; that must not wipe every chapter opening.
    expect(cls).not.toContain('\\fancypagestyle{plain}{\\fancyhf{}');
    expect(cls).toContain('\\renewcommand{\\cleardoublepage}');

    const single = buildClassFile(
      bookConfig((c) => {
        c.page.twoside = false;
      })
    );
    expect(single).not.toContain('\\renewcommand{\\cleardoublepage}');
  });

  it('never starts chapters on new pages twice through sectionbreak', () => {
    const cls = buildClassFile(
      bookConfig((c) => {
        c.frontMatter.sectionStartsNewPage = true;
      })
    );
    expect(cls).not.toContain('\\sectionbreak');
  });

  it('structures main.tex as front, main and back matter', () => {
    const config = bookConfig((c) => {
      c.modules.citations.enabled = true;
    });
    const tex = mainTex(config);
    const order = [
      '\\frontmatter',
      '\\maketitle',
      '\\clearpage\\tableofcontents',
      '\\mainmatter',
      '\\chapter{',
      '\\section{',
      '\\subsection{',
      '\\backmatter',
      '\\printbibliography',
    ].map((token) => tex.indexOf(token));
    expect(order.every((position) => position >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(tex).not.toContain('\\subsubsection{');
  });

  it('opens the first chapter before multicols, which cannot contain a page break', () => {
    const tex = mainTex(
      bookConfig((c) => {
        c.columns = { ...c.columns, count: 2, mode: 'multicol' };
        c.modules.tables.enabled = true;
      })
    );
    const begin = tex.indexOf('\\begin{multicols}');
    const end = tex.indexOf('\\end{multicols}');
    expect(tex.indexOf('\\chapter{')).toBeLessThan(begin);
    expect(tex.slice(begin, end)).not.toContain('\\chapter{');
    expect(tex.slice(begin, end)).not.toContain('\\begin{table}');
    expect(tex.slice(begin, end)).toContain('\\captionsetup{type=table}');
  });

  it('restores page styles only after mainmatter when pre-textual numbers are hidden', () => {
    const config = bookConfig((c) => {
      c.frontMatter.coverPage.enabled = true;
      c.frontMatter.titleSheet.enabled = true;
      c.frontMatter.startNumberingAtBody = true;
    });
    const cls = buildClassFile(config);
    expect(cls).toContain('\\newcommand{\\artisanbodystyle}{%\n\\fancypagestyle{plain}{%');
    expect(cls).toContain('\\AtBeginDocument{\\pagestyle{empty}}');

    const tex = mainTex(config);
    expect(tex.indexOf('\\artisanbodystyle')).toBeGreaterThan(tex.indexOf('\\mainmatter'));
    expect(tex).toContain('\\cleardoublepage\n\\artisantitlesheet');
    expect(tex).not.toContain('\\pagestyle{fancy}');
  });

  it('reapplies the chosen page numbering after the matter commands reset it', () => {
    const hidden = mainTex(
      bookConfig((c) => {
        c.numbering.pageStyle = 'none';
      })
    );
    expect(hidden).toContain('\\frontmatter\n\\pagenumbering{gobble}');
    expect(hidden).toContain('\\mainmatter\n\\pagenumbering{gobble}');
    expect(mainTex(bookConfig())).not.toContain('\\pagenumbering');
  });

  it.each(['same', 'empty', 'custom'] as const)(
    'leaves the title page style to the class when firstPageMode is %s',
    (firstPageMode) => {
      const config = bookConfig((c) => {
        c.headerFooter.firstPageMode = firstPageMode;
      });
      const tex = mainTex(config);
      expect(tex).toContain('\\maketitle\n\\clearpage');
      expect(tex).not.toContain('\\thispagestyle');
      expect(buildClassFile(config).includes('\\AtBeginDocument{\\thispagestyle{empty}}')).toBe(
        firstPageMode === 'empty'
      );
    }
  );

  it('uses chapters in the minimal skeleton', () => {
    const tex = buildMainTex(bookConfig(), 'class', 'minimal');
    expect(tex).toContain('\\chapter{Introdução}');
    expect(tex).not.toContain('\\section{');
  });
});
