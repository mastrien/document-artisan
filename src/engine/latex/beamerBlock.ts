import {
  DocumentLanguage,
  HeaderFooterLogoConfig,
  LogoSlot,
  SimpleAlign,
  TemplateConfig,
} from '../../types/template';
import {
  composeSlotWithLogo,
  formatSlotTextLatex,
  resolveTokenLatex,
  wrapSlotBackground,
} from './headerFooterBlock';

const ALIGN_COMMAND: Record<SimpleAlign, string> = {
  left: '\\raggedright',
  center: '\\centering',
  right: '\\raggedleft',
};

function fontSizeCmd(sizePt: number, leading: number): string {
  return `\\fontsize{${sizePt}}{${(sizePt * leading).toFixed(1)}}`;
}

function shapeCmd(italic: boolean, transform: 'none' | 'uppercase' | 'smallcaps'): string {
  if (transform === 'smallcaps') return '\\scshape';
  return italic ? '\\itshape' : '\\upshape';
}

function buildBeamerFontsAndColors(config: TemplateConfig): string[] {
  const tb = config.typography.titleBlock;
  const h1 = config.typography.headings.h1;
  const titleSeries = Number(tb.weight) >= 600 ? '\\bfseries' : '\\mdseries';

  return [
    '% --- Beamer Colors & Fonts ---',
    '\\setbeamertemplate{navigation symbols}{}',
    '\\setbeamercolor{structure}{fg=artisanAccent}',
    '\\setbeamercolor{normal text}{fg=artisanText,bg=artisanPaper}',
    '\\setbeamercolor{title}{fg=artisanTitleColor}',
    '\\setbeamercolor{subtitle}{fg=artisanMuted}',
    '\\setbeamercolor{frametitle}{fg=artisanH1,bg=}',
    `\\setbeamerfont{title}{family=\\titlefont, size=${fontSizeCmd(tb.fontSizePt, 1.18)}, series=${titleSeries}, shape=${shapeCmd(tb.italic, tb.transform)}}`,
    `\\setbeamerfont{subtitle}{size=${fontSizeCmd(tb.subtitleSizePt, 1.2)}, shape=${tb.subtitleItalic ? '\\itshape' : '\\upshape'}}`,
    `\\setbeamerfont{author}{size=${fontSizeCmd(tb.metaSizePt, 1.3)}}`,
    `\\setbeamerfont{frametitle}{family=\\headingfont, size=${fontSizeCmd(h1.fontSizePt, 1.22)}, series=${h1.bold ? '\\bfseries' : '\\mdseries'}, shape=${shapeCmd(h1.italic, h1.transform)}}`,
    `\\setbeamerfont{framesubtitle}{size=${fontSizeCmd(config.typography.headings.h2.fontSizePt, 1.2)}}`,
  ];
}

function buildTitlePageTemplate(config: TemplateConfig): string[] {
  const tb = config.typography.titleBlock;
  const title = tb.transform === 'uppercase' ? '\\MakeUppercase{\\inserttitle}' : '\\inserttitle';

  return [
    '\\setbeamertemplate{title page}{%',
    '  \\vfill',
    `  \\begingroup${ALIGN_COMMAND[tb.alignment]}`,
    '  {\\color{artisanAccent}\\rule{16mm}{1.5mm}}\\par\\vspace{8pt}',
    `  {\\usebeamerfont{title}\\usebeamercolor[fg]{title}${title}\\par}`,
    '  \\ifx\\insertsubtitle\\@empty\\else\\vspace{4pt}{\\usebeamerfont{subtitle}\\usebeamercolor[fg]{subtitle}\\insertsubtitle\\par}\\fi',
    '  \\vspace{10pt}{\\usebeamerfont{author}{\\bfseries\\insertauthor\\par}\\insertinstitute\\par\\insertdate\\par}',
    '  \\par\\endgroup',
    '  \\vfill',
    '}',
  ];
}

function buildFrameTitleContent(config: TemplateConfig): string {
  const h1 = config.typography.headings.h1;
  const title =
    h1.transform === 'uppercase' ? '\\MakeUppercase{\\insertframetitle}' : '\\insertframetitle';

  if (h1.decoration === 'leftBar') {
    return `{\\color{artisanH1}\\rule[-0.15em]{2.5pt}{1.05em}}\\hspace{0.45em}${title}\\par`;
  }
  if (h1.decoration === 'box') {
    const box = h1.box;
    const inner = box.fullWidth
      ? `\\parbox{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule\\relax}{${ALIGN_COMMAND[h1.alignment]}${title}}`
      : title;
    return `{\\setlength{\\fboxsep}{${box.paddingYPt}pt}\\setlength{\\fboxrule}{${box.borderWidthPt}pt}\\fcolorbox{artisanH1BoxBorder}{artisanH1BoxBg}{${inner}}}\\par`;
  }
  if (h1.decoration === 'bottomRule') {
    return `${title}\\par\\vspace{2pt}{\\color{artisanH1}\\hrule height 0.6pt}`;
  }
  return `${title}\\par`;
}

function buildFrameTitleTemplate(config: TemplateConfig): string[] {
  const h1 = config.typography.headings.h1;

  // Beamer already places this template inside the text margins, so it only has to fill them.
  return [
    '\\setbeamertemplate{frametitle}{%',
    '  \\nointerlineskip',
    `  \\noindent\\begin{minipage}{\\hsize}${ALIGN_COMMAND[h1.alignment]}`,
    `    \\vspace{${h1.spaceBeforePt}pt}\\usebeamerfont{frametitle}\\usebeamercolor[fg]{frametitle}%`,
    `    ${buildFrameTitleContent(config)}`,
    '    \\ifx\\insertframesubtitle\\@empty\\else{\\usebeamerfont{framesubtitle}\\usebeamercolor[fg]{framesubtitle}\\insertframesubtitle\\par}\\fi',
    `    \\vspace{${h1.spaceAfterPt}pt}`,
    '  \\end{minipage}%',
    '}',
  ];
}

function buildBeamerBand(config: TemplateConfig, band: 'headline' | 'footline'): string[] {
  const hf = config.headerFooter;
  const isHead = band === 'headline';
  const enabled = isHead ? hf.headerEnabled : hf.footerEnabled;
  if (!enabled) return [`\\setbeamertemplate{${band}}{}`];

  const logo: HeaderFooterLogoConfig = isHead ? hf.headerLogo : hf.footerLogo;
  const upper = isHead ? hf.headerUppercase : hf.footerUppercase;
  const tokens = isHead
    ? ([
        ['left', 'l', hf.headerLeft, hf.headerCustomLeft],
        ['center', 'c', hf.headerCenter, hf.headerCustomCenter],
        ['right', 'r', hf.headerRight, hf.headerCustomRight],
      ] as const)
    : ([
        ['left', 'l', hf.footerLeft, hf.footerCustomLeft],
        ['center', 'c', hf.footerCenter, hf.footerCustomCenter],
        ['right', 'r', hf.footerRight, hf.footerCustomRight],
      ] as const);
  const slots = tokens.map(([slot, stack, token, custom]) => {
    const text = formatSlotTextLatex(resolveTokenLatex(token, custom, config), stack, upper);
    return wrapSlotBackground(
      composeSlotWithLogo(slot as LogoSlot, text, logo, true),
      isHead ? hf.headerBgEnabled : hf.footerBgEnabled,
      isHead ? 'artisanHeaderBg' : 'artisanFooterBg'
    );
  });

  const sizePt = isHead ? hf.headerFontSizePt : hf.footerFontSizePt;
  const bold = (isHead ? hf.headerBold : hf.footerBold) ? '\\bfseries ' : '';
  const italic = (isHead ? hf.headerItalic : hf.footerItalic) ? '\\itshape ' : '';
  const color = isHead ? 'artisanHeaderText' : 'artisanFooterText';
  const style = `\\hffont${fontSizeCmd(sizePt, 1.2)}\\selectfont${bold}${italic}\\color{${color}}`;
  const rulePt = isHead ? hf.headerRulePt : hf.footerRulePt;
  const ruleColor = isHead ? 'artisanHeaderRule' : 'artisanFooterRule';
  const rule = `{\\color{${ruleColor}}\\hrule height ${rulePt}pt}`;
  const { margins, unit } = config.page;
  // \noindent keeps all three slots on one line: the \insert... macros do not leave vertical mode.
  const text = `      ${style}\\noindent ${slots[0]}\\hfill ${slots[1]}\\hfill ${slots[2]}\\par`;

  const body = isHead
    ? ['      \\vspace{4pt}', text, ...(rulePt > 0 ? [`      \\vspace{2pt}${rule}`] : [])]
    : [...(rulePt > 0 ? [`      ${rule}\\vspace{2pt}`] : []), text, '      \\vspace{4pt}'];

  return [
    `\\setbeamertemplate{${band}}{%`,
    '  \\leavevmode\\hbox to \\paperwidth{%',
    `    \\hspace*{${margins.left}${unit}}%`,
    `    \\vbox{\\hsize=\\dimexpr\\paperwidth-${margins.left + margins.right}${unit}\\relax`,
    ...body,
    '    }\\hss',
    '  }%',
    '}',
  ];
}

// Beamer names theorems through its own `translator` package, which does not follow babel.
const TRANSLATOR_LANGUAGE: Record<DocumentLanguage, string | null> = {
  brazilian: 'Portuguese',
  spanish: 'Spanish',
  english: null,
};

export function buildBeamerBlock(config: TemplateConfig): string[] {
  const language = TRANSLATOR_LANGUAGE[config.documentLanguage];
  return [
    ...(language ? [`\\uselanguage{${language}}`, `\\languagepath{${language}}`] : []),
    ...buildBeamerFontsAndColors(config),
    '',
    '% --- Beamer Title Page & Frame Titles ---',
    '\\makeatletter',
    ...buildTitlePageTemplate(config),
    ...buildFrameTitleTemplate(config),
    '\\makeatother',
    '',
    '% --- Beamer Header & Footer ---',
    ...buildBeamerBand(config, 'headline'),
    ...buildBeamerBand(config, 'footline'),
  ];
}
