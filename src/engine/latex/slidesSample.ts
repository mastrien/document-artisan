import { TemplateConfig } from '../../types/template';
import {
  buildSampleCiteCommand,
  buildSampleCodeListing,
  buildSampleDialogue,
  buildSampleEquation,
  buildSampleFigureHint,
  buildSampleTable,
  buildSampleTheorem,
  isPortugueseSample,
} from './sampleSnippets';
import { escapeLatex } from './utils';

function frame(title: string, body: string[], options = ''): string[] {
  return [`\\begin{frame}${options}{${title}}`, ...body.map((l) => l && `  ${l}`), '\\end{frame}', ''];
}

function buildCalloutLines(config: TemplateConfig): string[] {
  const isPt = isPortugueseSample(config);
  return [
    `\\begin{destaque}[${isPt ? 'Destaque' : 'Highlight'}]`,
    `  ${isPt ? 'Bloco configurado pelo módulo de caixas de destaque.' : 'Block styled via the Callouts module.'}`,
    '\\end{destaque}',
  ];
}

// Beamer columns ignore \columnsep and \columnseprule, so gap and divider are laid out by hand:
// `onlytextwidth` spreads the leftover width, which is exactly the gaps, between the columns.
function buildColumns(config: TemplateConfig, columns: string[][]): string[] {
  const { gapMm, ruleWidthPt } = config.columns;
  const gaps = columns.length - 1;
  const width = `\\dimexpr(\\textwidth-${gaps * gapMm}mm)/${columns.length}\\relax`;
  const divider = [
    `  \\begin{column}{${ruleWidthPt}pt}`,
    `    {\\color{artisanRule}\\rule[\\dimexpr 1.5ex-0.5\\textheight\\relax]{${ruleWidthPt}pt}{0.5\\textheight}}`,
    '  \\end{column}',
  ];

  return [
    '\\begin{columns}[T,onlytextwidth]',
    ...columns.flatMap((content, index) => [
      ...(index > 0 && ruleWidthPt > 0 ? divider : []),
      `  \\begin{column}{${width}}`,
      ...content.map((l) => `    ${l}`),
      '  \\end{column}',
    ]),
    '\\end{columns}',
  ];
}

function buildOverviewBody(config: TemplateConfig): string[] {
  const isPt = isPortugueseSample(config);
  const cite = config.modules.citations.enabled ? ` ${buildSampleCiteCommand(config)}` : '';
  const list = [
    '\\begin{itemize}',
    `  \\item ${isPt ? 'Separação entre conteúdo e estilo (.cls / .sty)' : 'Clean separation of content and styling (.cls / .sty)'}`,
    `  \\item ${isPt ? 'Margens, colunas e tipografia consistentes' : 'Consistent margins, columns, and typography'}`,
    `  \\item ${isPt ? 'Suporte completo a módulos LaTeX' : 'Modular LaTeX package integration'}${cite}`,
    '\\end{itemize}',
  ];
  const aside = config.modules.callouts.enabled ? buildCalloutLines(config) : [];
  const count = config.columns.count;
  if (count === 1) return [...list, ...aside];

  const extraText = isPt ? 'Conteúdo da coluna adicional.' : 'Content for the extra column.';
  const columns = [list, aside.length > 0 ? aside : [extraText]];
  if (count === 3) columns.push([extraText]);
  return buildColumns(config, columns);
}

export function buildSlidesSampleContent(
  config: TemplateConfig,
  contentMode: 'example' | 'minimal'
): string[] {
  const isPt = isPortugueseSample(config);
  const m = config.modules;
  // `plain` hides headline and footline on the title slide unless the user wants them there.
  const titleOptions = config.headerFooter.firstPageMode === 'same' ? '' : '[plain]';
  const lines: string[] = [`\\begin{frame}${titleOptions}`, '  \\titlepage', '\\end{frame}', ''];
  const references = m.citations.enabled
    ? frame(
        escapeLatex(m.citations.referencesTitle.trim() || (isPt ? 'Referências' : 'References')),
        ['\\printbibliography[heading=none]'],
        '[allowframebreaks]'
      )
    : [];

  if (contentMode === 'minimal') {
    lines.push(
      ...frame(isPt ? 'Primeiro Slide' : 'First Slide', [
        isPt ? 'Comece seu conteúdo aqui.' : 'Start your slide content here.',
      ]),
      ...references
    );
    return lines;
  }

  if (config.numbering.includeToc) {
    lines.push(...frame(isPt ? 'Roteiro' : 'Outline', ['\\tableofcontents']));
  }
  lines.push(`\\section{${isPt ? 'Visão Geral' : 'Overview'}}`);
  lines.push(
    ...frame(isPt ? 'Arquitetura do Modelo' : 'Template Architecture', buildOverviewBody(config))
  );
  if (m.dialogues.enabled) {
    lines.push(...frame(isPt ? 'Exemplo de Diálogo' : 'Dialogue Sample', buildSampleDialogue(config)));
  }
  if (m.math.enabled) {
    lines.push(
      ...frame(isPt ? 'Expressão Matemática' : 'Mathematical Expression', [
        ...buildSampleEquation(config),
        ...(m.math.theoremBoxes ? buildSampleTheorem(config) : []),
      ])
    );
  }
  if (m.tables.enabled) {
    lines.push(...frame(isPt ? 'Tabela Estruturada' : 'Structured Table', buildSampleTable(config)));
  }
  if (m.code.enabled) {
    // Listings are verbatim material, which Beamer only accepts in fragile frames; their
    // lines must not be indented, or the indentation ends up inside the listing.
    lines.push(
      `\\begin{frame}[fragile]{${isPt ? 'Trecho de Código' : 'Code Snippet'}}`,
      ...buildSampleCodeListing(),
      '\\end{frame}',
      ''
    );
  }
  if (m.images.enabled) {
    lines.push(...buildSampleFigureHint(config), '');
  }
  lines.push(...references);
  return lines;
}
