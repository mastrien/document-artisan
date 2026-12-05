import { TemplateConfig } from '../../types/template';
import {
  baseLatexClass,
  escapeLatex,
  getClassOptions,
  hasPreTextualPages,
  headingCommandsFor,
  pageNumberingCommand,
  sanitizeSlug,
} from './utils';

export function buildSampleContent(
  config: TemplateConfig,
  contentMode: 'example' | 'minimal'
): string[] {
  const isPt = config.documentLanguage === 'brazilian';
  const m = config.modules;
  const fm = config.frontMatter;

  if (config.documentType === 'slides') {
    const lines: string[] = ['\\begin{frame}[plain]', '  \\titlepage', '\\end{frame}', ''];
    if (contentMode === 'minimal') {
      lines.push(`\\begin{frame}{${isPt ? 'Primeiro Slide' : 'First Slide'}}`);
      lines.push(`  ${isPt ? 'Comece seu conteúdo aqui.' : 'Start your slide content here.'}`);
      lines.push('\\end{frame}');
      return lines;
    }

    lines.push(`\\section{${isPt ? 'Visão Geral' : 'Overview'}}`);
    lines.push(`\\begin{frame}{${isPt ? 'Arquitetura do Modelo' : 'Template Architecture'}}`);
    if (config.columns.count > 1) {
      lines.push(`  \\begin{multicols}{${config.columns.count}}`);
    }
    lines.push('  \\begin{itemize}');
    lines.push(
      `    \\item ${isPt ? 'Separação entre conteúdo e estilo (.cls / .sty)' : 'Clean separation of content and styling (.cls / .sty)'}`
    );
    lines.push(
      `    \\item ${isPt ? 'Margens, colunas e tipografia consistentes' : 'Consistent margins, columns, and typography'}`
    );
    lines.push(
      `    \\item ${isPt ? 'Suporte completo a módulos LaTeX' : 'Modular LaTeX package integration'}`
    );
    lines.push('  \\end{itemize}');
    if (m.callouts.enabled) {
      lines.push('');
      lines.push(`  \\begin{destaque}[${isPt ? 'Destaque' : 'Highlight'}]`);
      lines.push(
        `    ${isPt ? 'Bloco configurado pelo módulo de caixas de destaque.' : 'Block styled via the Callouts module.'}`
      );
      lines.push('  \\end{destaque}');
    }
    if (config.columns.count > 1) {
      lines.push('  \\end{multicols}');
    }
    lines.push('\\end{frame}');
    return lines;
  }

  const lines: string[] = [];
  const isBook = config.documentType === 'book';
  const [h1Cmd, h2Cmd, h3Cmd] = headingCommandsFor(config);
  if (isBook) {
    lines.push('\\frontmatter');
    // \frontmatter forces roman numerals, which would override a hidden page number.
    if (config.numbering.pageStyle === 'none') {
      lines.push(pageNumberingCommand(config));
    }
  }
  if (fm.coverPage.enabled) {
    lines.push('\\artisancoverpage');
  }
  if (fm.titleSheet.enabled) {
    // A printed book keeps the back of the cover blank, so the title sheet falls on a recto.
    if (isBook && fm.coverPage.enabled && config.page.twoside) {
      lines.push('\\cleardoublepage');
    }
    lines.push('\\artisantitlesheet');
  }
  if (!fm.coverPage.enabled && !fm.titleSheet.enabled) {
    lines.push('\\maketitle');
    if (isBook) {
      if (config.headerFooter.firstPageMode !== 'custom') {
        lines.push('\\thispagestyle{empty}');
      }
      lines.push('\\clearpage');
    }
  }
  if (fm.abstractBlock.enabled) {
    lines.push('\\artisanabstract');
  }
  if (fm.includeListOfFigures) {
    lines.push('\\clearpage\\listoffigures');
  }
  if (fm.includeListOfTables) {
    lines.push('\\clearpage\\listoftables');
  }
  if (config.numbering.includeToc) {
    if (
      config.documentType === 'monograph' ||
      isBook ||
      fm.coverPage.enabled ||
      fm.titleSheet.enabled
    ) {
      lines.push('\\clearpage\\tableofcontents');
    } else {
      lines.push('\\tableofcontents');
      lines.push(
        config.documentType === 'report' ? '\\clearpage' : '\\vspace{1em}'
      );
    }
  }
  const hidesPreTextualNumbers = fm.startNumberingAtBody && hasPreTextualPages(config);
  if (isBook) {
    lines.push('\\mainmatter');
    if (config.numbering.pageStyle !== 'arabic') {
      lines.push(pageNumberingCommand(config));
    }
    if (hidesPreTextualNumbers) {
      lines.push('\\artisanbodystyle');
    }
  } else if (hidesPreTextualNumbers) {
    lines.push('\\clearpage\\pagestyle{fancy}');
  }
  lines.push('');

  if (contentMode === 'minimal') {
    lines.push(`${h1Cmd}{${isPt ? 'Introdução' : 'Introduction'}}`);
    lines.push(
      isPt ? 'Escreva o conteúdo do seu documento aqui.' : 'Write your document content here.'
    );
    if (m.citations.enabled) {
      lines.push('');
      if (isBook) lines.push('\\backmatter');
      lines.push('\\printbibliography');
    }
    return lines;
  }

  const useMulticol =
    config.columns.count === 3 || (config.columns.count === 2 && config.columns.mode === 'multicol');

  const openingHeading = `${h1Cmd}{${isPt ? 'Fundamentação e Estrutura Tipográfica' : 'Typographic Foundation and Page Grid'}}`;
  // \chapter issues \clearpage, which multicols cannot contain.
  if (isBook) lines.push(openingHeading);
  if (useMulticol) {
    lines.push(`\\begin{multicols}{${config.columns.count}}`);
  }
  if (!isBook) lines.push(openingHeading);
  const citeCmd =
    m.citations.style === 'abnt'
      ? ' \\cite{silva2024,bringhurst2012}'
      : ' \\parencite{silva2024,bringhurst2012}';
  const footnoteCmd = m.footnotes.enabled
    ? `\\footnote{${isPt ? 'Nota explicativa formatada automaticamente segundo os parâmetros do modelo.' : 'Explanatory footnote formatted automatically by the template.'}}`
    : '';

  lines.push(
    isPt
      ? `Este documento demonstra o modelo gerado pelo Document Artisan. O espaçamento entre linhas, margens e famílias tipográficas seguem exatamente a configuração escolhida${footnoteCmd}${m.citations.enabled ? citeCmd : ''}.`
      : `This sample document demonstrates the template generated by Document Artisan. Line spacing, margins, and font families follow your exact configuration${footnoteCmd}${m.citations.enabled ? citeCmd : ''}.`
  );
  lines.push('');

  if (m.longQuotes.enabled) {
    lines.push('\\begin{citacaolonga}');
    lines.push(
      isPt
        ? 'A padronização editorial permite que pesquisadores concentrem esforços no rigor metodológico, garantindo que citações diretas longas, recuos e entrelinhas mantenham uniformidade normativa em todo o manuscrito (Silva; Almeida, 2024).'
        : 'Editorial standardization enables researchers to focus on methodological rigor while ensuring that long direct quotations, indentation, and leading stay uniform across the entire manuscript (Silva & Almeida, 2024).'
    );
    lines.push('\\end{citacaolonga}');
    lines.push('');
  }

  lines.push(`${h2Cmd}{${isPt ? 'Diretrizes de Composição' : 'Composition Guidelines'}}`);
  lines.push(`${h3Cmd}{${isPt ? 'Ajuste Fino Terciário' : 'Tertiary Subsections'}}`);
  lines.push('');

  if (m.lists.enabled) {
    lines.push('\\begin{itemize}');
    lines.push(
      `  \\item ${isPt ? 'Estrutura modular compatível com normas acadêmicas e modelos Word/DOCX.' : 'Modular structure compatible with academic standards and DOCX templates.'}`
    );
    lines.push(
      `  \\item ${isPt ? 'Controle independente de espaçamento, recuo e marcadores.' : 'Independent control of spacing, indentation, and list markers.'}`
    );
    lines.push('\\end{itemize}');
    lines.push('');
  }

  if (m.dialogues.enabled) {
    lines.push(`${h2Cmd}{${isPt ? 'Exemplo de Diálogo' : 'Dialogue Sample'}}`);
    lines.push('\\begin{dialogoblock}');
    lines.push(
      `  \\dialogo{Clara}{${isPt ? 'Ajustamos as margens e a largura das colunas antes da publicação?' : 'Did we finalize the margins and column widths before publishing?'}}`
    );
    lines.push(
      `  \\dialogo{Mateus}{${isPt ? 'Sim, e a fluidez da leitura melhorou imediatamente.' : 'Yes, and the reading rhythm improved immediately.'}}`
    );
    lines.push('\\end{dialogoblock}');
    lines.push('');
  }

  if (m.callouts.enabled) {
    lines.push(`\\begin{destaque}[${isPt ? 'Nota Editorial' : 'Editorial Note'}]`);
    lines.push(
      isPt
        ? 'Bloco de destaque configurado via tcolorbox, pronto para notas, avisos ou resumos.'
        : 'Callout box powered by tcolorbox, ready for notes, warnings, or key takeaways.'
    );
    lines.push('\\end{destaque}');
    lines.push('');
  }

  if (m.math.enabled) {
    lines.push(`${h2Cmd}{${isPt ? 'Expressão Matemática' : 'Mathematical Expression'}}`);
    if (m.math.numberedEquations) {
      lines.push('\\begin{equation}');
      lines.push('  E_{\\text{grid}} = \\sum_{i=1}^{n} \\frac{w_i \\cdot \\lambda_i}{\\Delta m}');
      lines.push('\\end{equation}');
    } else {
      lines.push('\\[ E_{\\text{grid}} = \\sum_{i=1}^{n} \\frac{w_i \\cdot \\lambda_i}{\\Delta m} \\]');
    }
    if (m.math.theoremBoxes) {
      lines.push('\\begin{theorem}');
      lines.push(
        isPt
          ? 'Para margens consistentes, a legibilidade ótima ocorre entre 55 e 75 caracteres por linha.'
          : 'Across consistent margins, optimal readability occurs between 55 and 75 characters per line.'
      );
      lines.push('\\end{theorem}');
    }
    lines.push('');
  }

  if (m.tables.enabled) {
    const tbl = m.tables;
    lines.push(`${h2Cmd}{${isPt ? 'Tabela Estruturada' : 'Structured Table'}}`);
    lines.push('\\begin{table}[h!]');
    lines.push(
      `  \\centering\\fontsize{${tbl.fontSizePt}}{${(tbl.fontSizePt * 1.2).toFixed(1)}}\\selectfont`
    );
    if (tbl.captionPosition === 'top') {
      lines.push(`  \\caption{${isPt ? 'Parâmetros do modelo' : 'Template configuration summary'}}`);
    }
    const colSpec = tbl.style === 'grid' ? '|l|l|l|' : 'lll';
    lines.push(`  \\begin{tabular}{${colSpec}}`);
    lines.push(tbl.style === 'grid' || tbl.style === 'abnt-open' || tbl.style === 'horizontal' ? '    \\hline' : '    \\toprule');
    const hdrRow = tbl.headerTint ? '    \\rowcolor{artisanTableHeaderBg} ' : '    ';
    const hdrFmt = (txt: string) => {
      const styled = tbl.headerUppercase ? txt.toUpperCase() : txt;
      const bolded = tbl.headerBold ? `\\textbf{${styled}}` : styled;
      return `\\color{artisanTableHeaderFg}${bolded}`;
    };
    lines.push(
      isPt
        ? `${hdrRow}${hdrFmt('Componente')} & ${hdrFmt('Configuração')} & ${hdrFmt('Estado')} \\\\`
        : `${hdrRow}${hdrFmt('Component')} & ${hdrFmt('Setting')} & ${hdrFmt('Status')} \\\\`
    );
    lines.push(tbl.style === 'grid' || tbl.style === 'abnt-open' || tbl.style === 'horizontal' ? '    \\hline' : '    \\midrule');
    lines.push(
      `    ${isPt ? 'Geometria' : 'Geometry'} & ${config.page.size.toUpperCase()} & Active \\\\`
    );
    lines.push(`    ${isPt ? 'Motor' : 'Engine'} & ${config.engine} & Ready \\\\`);
    lines.push(tbl.style === 'grid' || tbl.style === 'abnt-open' || tbl.style === 'horizontal' ? '    \\hline' : '    \\bottomrule');
    lines.push('  \\end{tabular}');
    if (tbl.captionPosition === 'bottom') {
      lines.push(`  \\caption{${isPt ? 'Parâmetros do modelo' : 'Template configuration summary'}}`);
    }
    if (tbl.showSourceLine) {
      const prefixTex = tbl.sourcePrefixBold
        ? `\\textbf{${escapeLatex(tbl.sourcePrefix)}}`
        : escapeLatex(tbl.sourcePrefix);
      lines.push(
        `  \\artisansource[${tbl.sourceAlign}]{${prefixTex} ${isPt ? 'Dados de configuração do Document Artisan (2026).' : 'Document Artisan configuration (2026).'}}`
      );
    }
    lines.push('\\end{table}');
    lines.push('');
  }

  if (m.code.enabled) {
    lines.push(`${h2Cmd}{${isPt ? 'Trecho de Código' : 'Code Snippet'}}`);
    lines.push('\\begin{lstlisting}[language=Python]');
    lines.push('def compute_measure(page_width_mm, margin_left, margin_right):');
    lines.push('    return page_width_mm - (margin_left + margin_right)');
    lines.push('\\end{lstlisting}');
    lines.push('');
  }

  if (m.images.enabled) {
    lines.push('% Example figure macro (place sample.png inside your graphics folder):');
    lines.push(
      `% \\artisanfigure{sample.png}{${isPt ? 'Legenda da figura' : 'Figure caption'}}{${isPt ? 'Elaborado pelo autor (2026).' : 'Author (2026).'}}`
    );
    lines.push('');
  }

  if (useMulticol) {
    lines.push('\\end{multicols}');
  }

  if (isBook) {
    lines.push(`${h1Cmd}{${isPt ? 'Considerações Finais' : 'Closing Remarks'}}`);
    lines.push(
      isPt
        ? 'Um segundo capítulo permite conferir a abertura de capítulos, os cabeçalhos correntes e a numeração.'
        : 'A second chapter shows chapter openings, running heads, and numbering.'
    );
    lines.push('');
  }

  if (m.citations.enabled) {
    lines.push('');
    if (isBook) lines.push('\\backmatter');
    const refTitle = m.citations.referencesTitle.trim();
    lines.push(
      refTitle ? `\\printbibliography[title={${escapeLatex(refTitle)}}]` : '\\printbibliography'
    );
  }

  return lines;
}

export function buildMainTex(
  config: TemplateConfig,
  variant: 'class' | 'style',
  contentMode: 'example' | 'minimal'
): string {
  const slug = sanitizeSlug(config.templateSlug);
  const baseClass = baseLatexClass(config);
  const classOpts = getClassOptions(config);

  const lines: string[] = [
    `% ============================================================================`,
    `% main.tex — Using ${variant === 'class' ? `${slug}.cls (Document Class)` : `${slug}.sty (Style Package)`}`,
    `% Compile with: ${config.engine}${config.modules.citations.enabled ? ' -> biber -> ' + config.engine : ''}`,
    `% ============================================================================`,
  ];

  if (variant === 'class') {
    lines.push(`\\documentclass{${slug}}`);
  } else {
    lines.push(`\\documentclass[${classOpts.join(', ')}]{${baseClass}}`);
    lines.push(`\\usepackage{${slug}}`);
  }

  lines.push('');
  lines.push('% Load separated document metadata & author definitions');
  lines.push('\\input{metadata}');
  lines.push('');
  lines.push('\\begin{document}');
  lines.push('');
  lines.push(...buildSampleContent(config, contentMode));
  lines.push('');
  lines.push('\\end{document}');

  return lines.join('\n');
}

export function buildReferencesBib(): string {
  return `@book{bringhurst2012,
  author    = {Robert Bringhurst},
  title     = {The Elements of Typographic Style},
  edition   = {4},
  publisher = {Hartley \\& Marks},
  year      = {2012}
}

@article{silva2024,
  author    = {Ana Paula Silva and Ricardo Almeida},
  title     = {Padronização Modular de Modelos Tipográficos em LaTeX},
  journal   = {Revista Brasileira de Design Editorial},
  year      = {2024},
  volume    = {12},
  number    = {2},
  pages     = {44--61}
}

@book{knuth1984,
  author    = {Donald E. Knuth},
  title     = {The {\\TeX}book},
  publisher = {Addison-Wesley},
  year      = {1984}
}
`;
}

export function buildReadme(
  config: TemplateConfig,
  options: { includeClass: boolean; includeStyle: boolean }
): string {
  const slug = sanitizeSlug(config.templateSlug);
  const bibStep = config.modules.citations.enabled ? `biber main\n` : '';
  const compileCmd = `${config.engine} main.tex\n${bibStep}${config.engine} main.tex`;
  const fontFiles = config.customFonts.flatMap((fam) =>
    Object.values(fam.variants)
      .filter((v): v is NonNullable<typeof v> => Boolean(v))
      .map((v) => v.fileName)
  );

  return `# ${config.metadata.title} (${slug})

Generated with **Document Artisan**.

## Package Contents
${options.includeClass ? `- **\`${slug}.cls\`**: Standalone LaTeX Document Class (used via \`\\documentclass{${slug}}\`).\n` : ''}${options.includeStyle ? `- **\`${slug}.sty\`**: Reusable LaTeX Style Package (used via \`\\usepackage{${slug}}\`).\n` : ''}- **\`metadata.tex\`**: Document metadata, title, institution, and structured authors template (imported by \`main.tex\`).\n${config.modules.citations.enabled ? `- **\`${config.modules.citations.bibFile || 'references.bib'}\`**: Sample BibLaTeX bibliography (${config.modules.citations.style}).\n` : ''}${fontFiles.length > 0 ? `- **\`fonts/\`**: Bundled custom font files (${fontFiles.join(', ')}).\n` : ''}
## How to Compile

\`\`\`bash
${compileCmd}
\`\`\`

Recommended engine: **${config.engine}**
`;
}
