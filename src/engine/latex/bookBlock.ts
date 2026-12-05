import { TemplateConfig } from '../../types/template';

/**
 * Page styles that only the book class needs. `footerLines` are the fancyhdr commands of the
 * running footer, replayed on chapter openings (which LaTeX typesets in the `plain` style).
 */
export function buildBookPageStyles(
  config: TemplateConfig,
  footerLines: string[],
  hidesPreTextualNumbers: boolean
): string[] {
  const plainStyle = [
    '\\fancypagestyle{plain}{%',
    '  \\fancyhf{}%',
    '  \\renewcommand{\\headrulewidth}{0pt}%',
    ...footerLines.map((line) => `  ${line}%`),
    '}',
  ];
  const lines: string[] = [];

  if (hidesPreTextualNumbers) {
    // `plain` stays blank through the front matter; main.tex calls this after \mainmatter.
    lines.push('\\newcommand{\\artisanbodystyle}{%', ...plainStyle, '\\pagestyle{fancy}}');
  } else {
    lines.push(...plainStyle);
  }

  if (config.page.twoside) {
    // Blank versos inserted before a chapter must not carry running heads or a page number.
    lines.push(
      '\\makeatletter',
      '\\renewcommand{\\cleardoublepage}{\\clearpage\\if@twoside\\ifodd\\c@page\\else\\hbox{}\\thispagestyle{empty}\\newpage\\if@twocolumn\\hbox{}\\newpage\\fi\\fi\\fi}',
      '\\makeatother'
    );
  }

  return lines;
}
