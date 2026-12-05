import JSZip from 'jszip';

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// 1x1 PNG, valid for graphicx.
export const PNG_BYTES = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
    'base64'
  )
);

const xml = (root: string, inner: string) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><${root} ${NS}>${inner}</${root}>`;

const relationships = (entries: [string, string, string][]) =>
  `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`)
    .join('')}</Relationships>`;

export const text = (value: string, rPr = '') =>
  `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${value}</w:t></w:r>`;

export const field = (instruction: string, cached: string) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instruction} </w:instrText></w:r>` +
  `<w:r><w:fldChar w:fldCharType="separate"/></w:r>${text(cached)}<w:r><w:fldChar w:fldCharType="end"/></w:r>`;

export const paragraph = (inner: string, pPr = '') =>
  `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${inner}</w:p>`;

const styled = (styleId: string, inner: string) => paragraph(inner, `<w:pStyle w:val="${styleId}"/>`);

const picture = (relationshipId: string) =>
  `<w:r><w:drawing><wp:inline><wp:extent cx="720000" cy="432000"/><a:graphic><a:graphicData><a:blip r:embed="${relationshipId}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;

const style = (id: string, name: string, pPr: string, rPr: string, extra = '') =>
  `<w:style w:type="paragraph" w:styleId="${id}"${extra}><w:name w:val="${name}"/>` +
  `${id === 'Normal' ? '' : '<w:basedOn w:val="Normal"/>'}<w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;

const STYLES = xml(
  'w:styles',
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/><w:sz w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults>' +
    style('Normal', 'Normal', '<w:jc w:val="both"/><w:spacing w:line="360" w:lineRule="auto" w:after="120"/><w:ind w:firstLine="709"/>', '<w:sz w:val="24"/>', ' w:default="1"') +
    style('Ttulo1', 'heading 1', '<w:numPr><w:numId w:val="1"/></w:numPr><w:jc w:val="left"/><w:ind w:firstLine="0"/><w:spacing w:before="240" w:after="120"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:color="1F4E79"/></w:pBdr><w:outlineLvl w:val="0"/>', '<w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:caps/><w:color w:val="1F4E79"/><w:sz w:val="28"/>') +
    style('Ttulo2', 'heading 2', '<w:ind w:firstLine="0"/><w:outlineLvl w:val="1"/>', '<w:i/><w:color w:themeColor="accent1"/><w:sz w:val="26"/>') +
    style('Title', 'Title', '<w:jc w:val="center"/>', '<w:b/><w:sz w:val="40"/>') +
    style('Caption', 'caption', '<w:jc w:val="center"/><w:ind w:firstLine="0"/>', '<w:i/><w:sz w:val="18"/>')
);

const THEME = `<?xml version="1.0"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme name="t"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:accent1><a:srgbClr val="C00000"/></a:accent1></a:clrScheme><a:fontScheme name="t"><a:majorFont><a:latin typeface="Cambria"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`;

const NUMBERING = xml(
  'w:numbering',
  '<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="upperRoman"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>' +
    '<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="–"/><w:pPr><w:ind w:left="720"/></w:pPr></w:lvl></w:abstractNum>' +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>'
);

const TABLE =
  '<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>' +
  `<w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:fill="DEEAF6"/></w:tcPr>${paragraph(text('Cabeçalho'))}</w:tc></w:tr></w:tbl>`;

const BODY =
  styled('Title', text('Relatório de Ensaios')) +
  paragraph(field('TOC \\o "1-3"', 'Sumário gerado')) +
  styled('Ttulo1', text('Introdução')) +
  paragraph(text('Texto corrido do relatório, longo o bastante para dominar a estatística do documento. '.repeat(4))) +
  paragraph(text('Um item de lista'), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>') +
  styled('Ttulo2', text('Método')) +
  paragraph(text('Mais texto corrido para o corpo do documento.')) +
  styled('Caption', text('Tabela ') + field('SEQ Tabela', '1') + text(' – Resultados')) +
  TABLE;

const SECTION =
  '<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:headerReference w:type="first" r:id="rIdFirstHeader"/>' +
  '<w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/>' +
  '<w:pgMar w:top="1701" w:bottom="1134" w:left="1701" w:right="1134" w:header="709" w:footer="567"/>' +
  '<w:cols w:space="708"/><w:titlePg/></w:sectPr>';

const HEADER = xml(
  'w:hdr',
  paragraph(
    picture('rIdLogo') + '<w:r><w:tab/></w:r>' + '<w:r><w:tab/></w:r>' + text('Laboratório &amp; Ensaios', '<w:sz w:val="18"/><w:color w:val="595959"/>'),
    '<w:pBdr><w:bottom w:val="single" w:sz="6" w:color="1F4E79"/></w:pBdr>'
  )
);

const FOOTER = xml(
  'w:ftr',
  paragraph(text('Página ') + field('PAGE', '1') + text(' de ') + field('NUMPAGES', '9'), '<w:jc w:val="center"/>')
);

export interface FixtureOverrides {
  body?: string;
  section?: string;
  styles?: string;
  extra?: Record<string, string | Uint8Array>;
}

export async function buildDocx(overrides: FixtureOverrides = {}): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('word/document.xml', xml('w:document', `<w:body>${overrides.body ?? BODY}${overrides.section ?? SECTION}</w:body>`));
  zip.file('word/styles.xml', overrides.styles ?? STYLES);
  zip.file('word/theme/theme1.xml', THEME);
  zip.file('word/numbering.xml', NUMBERING);
  zip.file('word/settings.xml', xml('w:settings', '<w:autoHyphenation/>'));
  zip.file('word/header1.xml', HEADER);
  zip.file('word/header2.xml', xml('w:hdr', paragraph('')));
  zip.file('word/footer1.xml', FOOTER);
  zip.file('word/media/logo.png', PNG_BYTES);
  zip.file(
    'word/_rels/document.xml.rels',
    relationships([
      ['rIdHeader', 'header', 'header1.xml'],
      ['rIdFirstHeader', 'header', 'header2.xml'],
      ['rIdFooter', 'footer', 'footer1.xml'],
    ])
  );
  zip.file('word/_rels/header1.xml.rels', relationships([['rIdLogo', 'image', 'media/logo.png']]));
  zip.file(
    'docProps/core.xml',
    '<?xml version="1.0"?><cp:coreProperties xmlns:cp="c" xmlns:dc="d" xmlns:dcterms="t"><dc:creator>Marina Duarte</dc:creator><dcterms:modified>2026-03-04T10:00:00Z</dcterms:modified></cp:coreProperties>'
  );
  for (const [path, content] of Object.entries(overrides.extra ?? {})) zip.file(path, content);
  return zip.generateAsync({ type: 'uint8array' });
}
