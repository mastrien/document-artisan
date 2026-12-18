import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../data/presets';
import { TemplateConfig } from '../../types/template';
import { buildClassFile, buildMainTex, buildStyleFile } from '../latexGenerator';

function slidesConfig(patch: (config: TemplateConfig) => void = () => {}): TemplateConfig {
  const preset = PRESETS.find((p) => p.id === 'academic-slides')!;
  const config = structuredClone(preset.config);
  patch(config);
  return config;
}

function enableEveryModule(config: TemplateConfig): void {
  for (const module of Object.values(config.modules)) module.enabled = true;
  config.modules.math.theoremBoxes = true;
}

describe('latexGenerator — slides mode', () => {
  it('limits the slides preset to fonts installed with Windows', () => {
    const fontIds = Object.entries(slidesConfig().typography)
      .filter(([key]) => key.endsWith('FontId'))
      .map(([, id]) => id as string);
    const native = ['Times New Roman', 'Courier New', 'Arial', 'Calibri', 'Cambria'];
    expect(fontIds).toHaveLength(6);
    expect(fontIds.filter((id) => !native.some((name) => id === `system:${name}`))).toEqual([]);
  });

  it.each([
    ['slide16x9', 'aspectratio=169'],
    ['slide4x3', 'aspectratio=43'],
  ] as const)('passes the %s aspect ratio to Beamer in both formats', (size, option) => {
    const config = slidesConfig((c) => {
      c.page.size = size;
    });
    expect(buildClassFile(config)).toContain(`\\LoadClass[${option}, 11pt, xcolor=table]{beamer}`);
    expect(buildMainTex(config, 'style', 'example')).toContain(
      `\\documentclass[${option}, 11pt, xcolor=table]{beamer}`
    );
  });

  it('sets running text in the body font, which Beamer takes from the sans family', () => {
    const config = slidesConfig((c) => {
      c.typography.bodyFontId = 'system:Cambria';
      c.typography.headingFontId = 'system:Arial';
      c.typography.baseFontSizePt = 14;
    });
    const cls = buildClassFile(config);
    expect(cls).toContain('\\setsansfont{Cambria}');
    expect(cls).toMatch(/\\newfontfamily\\headingfont[^\n]*\{Arial\}/);
    expect(cls).not.toContain('\\RequirePackage{fontsize}');
  });

  it('applies title and H1 typography to the title page and frame titles', () => {
    const config = slidesConfig();
    for (const output of [buildClassFile(config), buildStyleFile(config)]) {
      expect(output).toContain('\\setbeamercolor{frametitle}{fg=artisanH1,bg=}');
      expect(output).toContain('\\setbeamerfont{frametitle}{family=\\headingfont, size=\\fontsize{15}{18.3}');
      expect(output).toContain('\\setbeamertemplate{title page}{%');
      expect(output).toContain('\\begin{minipage}{\\hsize}\\raggedright');
      expect(output).toContain('\\rule[-0.15em]{2.5pt}{1.05em}');
    }
  });

  it('reads running header and footer text from metadata.tex through Beamer', () => {
    const cls = buildClassFile(slidesConfig());
    expect(cls).toContain('\\noindent \\insertshorttitle\\hfill');
    expect(cls).toContain('\\insertshortauthor\\hfill \\insertshortinstitute\\hfill');
    expect(cls).not.toContain('Rafael Nogueira');
  });

  it('keeps uploaded logos in the headline and footline', () => {
    const config = slidesConfig((c) => {
      c.headerFooter.footerLogo = {
        ...c.headerFooter.footerLogo,
        enabled: true,
        fileName: 'footer-logo.png',
        buffer: new ArrayBuffer(8),
        heightMm: 5,
      };
    });
    expect(buildClassFile(config)).toContain('\\includegraphics[height=5mm]{assets/footer-logo.png}');
  });

  it('removes a disabled headline instead of leaving the theme default', () => {
    const cls = buildClassFile(
      slidesConfig((c) => {
        c.headerFooter.headerEnabled = false;
      })
    );
    expect(cls).toContain('\\setbeamertemplate{headline}{}');
  });

  it('never loads packages or definitions that clash with Beamer', () => {
    const cls = buildClassFile(
      slidesConfig((c) => {
        enableEveryModule(c);
      })
    );
    for (const clash of [
      '\\RequirePackage{enumitem}',
      '\\setlist',
      '\\newtheorem',
      '\\RequirePackage{amsthm}',
      '\\RequirePackage{hyperref}',
      '\\RequirePackage{fancyhdr}',
      '\\RequirePackage{caption}',
      '\\RequirePackage{subcaption}',
      '\\RequirePackage{footmisc}',
      ']{geometry}',
    ]) {
      expect(cls).not.toContain(clash);
    }
    expect(cls).toContain('\\setbeamertemplate{itemize item}{\\textbullet}');
    expect(cls).toContain('\\setbeamertemplate{caption}[numbered]');
    expect(cls).not.toContain('\\captionof');
    expect(cls).not.toContain('\\captionsetup');
    expect(cls.match(/\\RequirePackage\[most\]\{tcolorbox\}/g) ?? []).toHaveLength(1);
  });

  it.each([
    ['brazilian', 'Portuguese'],
    ['spanish', 'Spanish'],
  ] as const)('translates Beamer theorem names for %s documents', (language, dictionary) => {
    const cls = buildClassFile(
      slidesConfig((c) => {
        c.documentLanguage = language;
      })
    );
    expect(cls).toContain(`\\uselanguage{${dictionary}}`);
  });

  it('demonstrates every enabled module in its own frame, with fragile listings', () => {
    const config = slidesConfig((c) => {
      enableEveryModule(c);
      c.numbering.includeToc = true;
    });
    const tex = buildMainTex(config, 'class', 'example');
    expect(tex).toContain('\\tableofcontents');
    expect(tex).toContain('\\begin{columns}[T,onlytextwidth]');
    expect(tex).not.toContain('\\begin{multicols}');
    expect(tex).toContain('\\begin{dialogoblock}');
    expect(tex).toContain('\\begin{theorem}');
    expect(tex).toContain('\\begin{table}[h!]');
    expect(tex).toContain('\\begin{tabular}');
    expect(tex).not.toContain('\\captionof');
    expect(tex).not.toContain('\\captionsetup');
    expect(tex).toMatch(/\\begin\{frame\}\[fragile\]\{[^}]+\}\n\\begin\{lstlisting\}/);
    expect(tex).toContain('\\begin{frame}[allowframebreaks]{Referências}');
    expect(tex).toContain('\\printbibliography[heading=none]');
    expect(tex.match(/\\begin\{frame\}/g)).toHaveLength(tex.match(/\\end\{frame\}/g)!.length);
  });

  it('lays out the columns from the configured gap and divider', () => {
    const config = slidesConfig((c) => {
      c.columns = { ...c.columns, count: 3, gapMm: 9, ruleWidthPt: 2 };
    });
    const tex = buildMainTex(config, 'class', 'example');
    expect(tex).toContain('\\begin{columns}[T,onlytextwidth]');
    expect(tex.split('\\begin{column}{\\dimexpr(\\textwidth-18mm)/3\\relax}')).toHaveLength(4);
    expect(tex.match(/\\color\{artisanRule\}/g)).toHaveLength(2);

    config.columns.ruleWidthPt = 0;
    expect(buildMainTex(config, 'class', 'example')).not.toContain('artisanRule');
  });

  it('shows header and footer on the title slide only when the first page matches the others', () => {
    expect(buildMainTex(slidesConfig(), 'class', 'example')).toContain('\\begin{frame}[plain]');
    const same = slidesConfig((c) => {
      c.headerFooter.firstPageMode = 'same';
    });
    expect(buildMainTex(same, 'class', 'example')).toContain('\\begin{frame}\n  \\titlepage');
  });
});
