import { TemplateConfig } from '../../types/template';
import { escapeLatex, usesMulticol } from './utils';

// Module demonstrations shared by the paper sample (main.tex) and the slide deck sample.

export function isPortugueseSample(config: TemplateConfig): boolean {
  return config.documentLanguage === 'brazilian';
}

export function buildSampleCiteCommand(config: TemplateConfig): string {
  const command = config.modules.citations.style === 'abnt' ? '\\cite' : '\\parencite';
  return `${command}{silva2024,bringhurst2012}`;
}

export function buildSampleDialogue(config: TemplateConfig): string[] {
  const isPt = isPortugueseSample(config);
  return [
    '\\begin{dialogoblock}',
    `  \\dialogo{Clara}{${isPt ? 'Ajustamos as margens e a largura das colunas antes da publicação?' : 'Did we finalize the margins and column widths before publishing?'}}`,
    `  \\dialogo{Mateus}{${isPt ? 'Sim, e a fluidez da leitura melhorou imediatamente.' : 'Yes, and the reading rhythm improved immediately.'}}`,
    '\\end{dialogoblock}',
  ];
}

export function buildSampleEquation(config: TemplateConfig): string[] {
  const formula = 'E_{\\text{grid}} = \\sum_{i=1}^{n} \\frac{w_i \\cdot \\lambda_i}{\\Delta m}';
  return config.modules.math.numberedEquations
    ? ['\\begin{equation}', `  ${formula}`, '\\end{equation}']
    : [`\\[ ${formula} \\]`];
}

export function buildSampleTheorem(config: TemplateConfig): string[] {
  return [
    '\\begin{theorem}',
    isPortugueseSample(config)
      ? 'Para margens consistentes, a legibilidade ótima ocorre entre 55 e 75 caracteres por linha.'
      : 'Across consistent margins, optimal readability occurs between 55 and 75 characters per line.',
    '\\end{theorem}',
  ];
}

export function buildSampleTable(config: TemplateConfig): string[] {
  const tbl = config.modules.tables;
  const isPt = isPortugueseSample(config);
  const inMulticol = usesMulticol(config);
  const usesHline = tbl.style === 'grid' || tbl.style === 'abnt-open' || tbl.style === 'horizontal';
  const caption = `  \\caption{${isPt ? 'Parâmetros do modelo' : 'Template configuration summary'}}`;
  const headerCell = (text: string) => {
    const styled = tbl.headerUppercase ? text.toUpperCase() : text;
    const bolded = tbl.headerBold ? `\\textbf{${styled}}` : styled;
    return `\\color{artisanTableHeaderFg}${bolded}`;
  };
  const headerTint = tbl.headerTint ? '    \\rowcolor{artisanTableHeaderBg} ' : '    ';
  const headerLabels = isPt
    ? ['Componente', 'Configuração', 'Estado']
    : ['Component', 'Setting', 'Status'];

  // multicols drops single-column table floats, so emit a non-floating minipage with
  // \captionsetup{type=table} (keeps hyperref's hypcap anchor without caption warnings).
  const lines: string[] = [
    inMulticol
      ? '\\par\\vspace{6pt}\\noindent\\begin{minipage}{\\linewidth}'
      : '\\begin{table}[h!]',
    `  \\centering${inMulticol ? '\\captionsetup{type=table}' : ''}\\fontsize{${tbl.fontSizePt}}{${(tbl.fontSizePt * 1.2).toFixed(1)}}\\selectfont`,
  ];
  if (tbl.captionPosition === 'top') lines.push(caption);
  if (inMulticol) {
    const colSpec =
      tbl.style === 'grid'
        ? '|>{\\raggedright\\arraybackslash}X|>{\\raggedright\\arraybackslash}X|l|'
        : '>{\\raggedright\\arraybackslash}X >{\\raggedright\\arraybackslash}X l';
    lines.push(`  \\begin{tabularx}{\\linewidth}{${colSpec}}`);
  } else {
    lines.push(`  \\begin{tabular}{${tbl.style === 'grid' ? '|l|l|l|' : 'lll'}}`);
  }
  lines.push(usesHline ? '    \\hline' : '    \\toprule');
  lines.push(`${headerTint}${headerLabels.map(headerCell).join(' & ')} \\\\`);
  lines.push(usesHline ? '    \\hline' : '    \\midrule');
  lines.push(`    ${isPt ? 'Geometria' : 'Geometry'} & ${config.page.size.toUpperCase()} & Active \\\\`);
  lines.push(`    ${isPt ? 'Motor' : 'Engine'} & ${config.engine} & Ready \\\\`);
  lines.push(usesHline ? '    \\hline' : '    \\bottomrule');
  lines.push(inMulticol ? '  \\end{tabularx}' : '  \\end{tabular}');
  if (tbl.captionPosition === 'bottom') lines.push(caption);
  if (tbl.showSourceLine) {
    const prefixTex = tbl.sourcePrefixBold
      ? `\\textbf{${escapeLatex(tbl.sourcePrefix)}}`
      : escapeLatex(tbl.sourcePrefix);
    lines.push(
      `  \\artisansource[${tbl.sourceAlign}]{${prefixTex} ${isPt ? 'Dados de configuração do Document Artisan (2026).' : 'Document Artisan configuration (2026).'}}`
    );
  }
  lines.push(inMulticol ? '\\end{minipage}\\par\\vspace{6pt}' : '\\end{table}');
  return lines;
}

export function buildSampleCodeListing(): string[] {
  return [
    '\\begin{lstlisting}[language=Python]',
    'def compute_measure(page_width_mm, margin_left, margin_right):',
    '    return page_width_mm - (margin_left + margin_right)',
    '\\end{lstlisting}',
  ];
}

export function buildSampleFigureHint(config: TemplateConfig): string[] {
  const isPt = isPortugueseSample(config);
  return [
    '% Example figure macro (place sample.png inside your graphics folder):',
    `% \\artisanfigure{sample.png}{${isPt ? 'Legenda da figura' : 'Figure caption'}}{${isPt ? 'Elaborado pelo autor (2026).' : 'Author (2026).'}}`,
  ];
}
