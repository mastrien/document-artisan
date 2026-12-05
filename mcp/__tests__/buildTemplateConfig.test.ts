import { describe, expect, it } from 'vitest';
import { buildClassFile } from '../../src/engine/latexGenerator';
import { analyzeDocx } from '../docx/analyzeDocx';
import { buildTemplateFromDocx, slugFromName } from '../config/buildTemplateConfig';
import { buildDocx, paragraph, text } from './docxFixture';

const generate = async (bytes: Uint8Array) => buildTemplateFromDocx(bytes, { slug: 'Relatório Técnico' });

describe('DOCX → TemplateConfig', () => {
  it('builds slugs without losing accented letters', () => {
    expect(slugFromName('Relatório Técnico (v2)')).toBe('relatorio-tecnico-v2');
  });

  it('reads page geometry, language and metadata', async () => {
    const { config } = await generate(await buildDocx());
    expect(config.documentType).toBe('report');
    expect(config.documentLanguage).toBe('brazilian');
    expect(config.page.size).toBe('a4');
    expect(config.page.margins).toMatchObject({ top: 30, bottom: 20, left: 30, right: 20 });
    expect(config.metadata).toMatchObject({
      title: 'Relatório de Ensaios',
      author: 'Marina Duarte',
      date: '2026',
    });
  });

  it('takes body typography from the dominant paragraphs, resolving theme fonts', async () => {
    const { config } = await generate(await buildDocx());
    expect(config.typography).toMatchObject({
      bodyFontId: 'system:Calibri',
      headingFontId: 'system:Cambria',
      baseFontSizePt: 12,
      alignment: 'justify',
      lineSpacing: 1.5,
      paragraphIndentMm: 12.5,
      paragraphSkipPt: 6,
      hyphenation: true,
    });
  });

  it('maps heading styles, numbering and theme colors', async () => {
    const { config } = await generate(await buildDocx());
    expect(config.typography.headings.h1).toMatchObject({
      fontSizePt: 14,
      bold: true,
      transform: 'uppercase',
      color: '#1f4e79',
      decoration: 'bottomRule',
      numberSeparator: 'dot',
    });
    expect(config.typography.headings.h2).toMatchObject({ italic: true, color: '#c00000' });
    expect(config.numbering).toMatchObject({ sectionDepth: 1, sectionStyle: 'roman', includeToc: true });
  });

  it('turns header, footer, fields and first-page settings into slots', async () => {
    const { config, assets } = await generate(await buildDocx());
    const hf = config.headerFooter;
    expect(hf).toMatchObject({
      headerLeft: 'empty',
      headerRight: 'custom',
      headerCustomRight: 'Laboratório & Ensaios',
      headerFontSizePt: 9,
      headerRulePt: 0.75,
      footerCenter: 'pageOfTotal',
      firstPageMode: 'empty',
    });
    expect(hf.headerLogo).toMatchObject({ enabled: true, slot: 'left', placement: 'replaceSlot', heightMm: 12 });
    expect(hf.headerLogo.fileName).toMatch(/^header-relatorio-tecnico-[0-9a-f]{8}\.png$/);
    expect(hf.headerLogo.buffer).toBeUndefined();
    expect(assets.map((a) => a.fileName)).toEqual([hf.headerLogo.fileName]);
  });

  it('enables only the modules the document actually uses', async () => {
    const { config } = await generate(await buildDocx());
    expect(config.modules.tables).toMatchObject({
      enabled: true,
      style: 'grid',
      headerTint: true,
      headerBgColor: '#deeaf6',
      captionPrefix: 'Tabela',
      captionSeparator: 'endash',
      captionPosition: 'top',
    });
    expect(config.modules.lists).toMatchObject({ enabled: true, bulletStyle: 'dash', leftMarginMm: 12.7 });
    for (const unused of ['citations', 'dialogues', 'code', 'callouts', 'math', 'footnotes'] as const) {
      expect(config.modules[unused].enabled).toBe(false);
    }
  });

  it('leaks no sample content from the base preset into any document type', async () => {
    for (const documentType of ['article', 'monograph', 'report', 'book'] as const) {
      const { config } = await buildTemplateFromDocx(await buildDocx(), { slug: 'x', documentType });
      const json = JSON.stringify(config);
      for (const sample of ['Ana Carolina', 'Mariana Ribeiro', 'Helena', 'Marcos Vinícius', 'Automação Tipográfica']) {
        expect(json).not.toContain(sample);
      }
      expect(buildClassFile(config)).toContain('\\ProvidesClass{x}');
    }
  });

  it('refuses font names that could inject LaTeX', async () => {
    const body = paragraph(text('Corpo', '<w:rFonts w:ascii="Arial}\\input{segredo" w:hAnsi="x"/>'));
    const { config, warnings } = await generate(await buildDocx({ body }));
    expect(config.typography.bodyFontId).toBe('system:Times New Roman');
    expect(buildClassFile(config)).not.toContain('segredo');
    expect(warnings.join(' ')).toContain('unsupported characters');
  });

  it('replaces Office cloud fonts, which no TeX engine can load, and says so', async () => {
    const body = paragraph(text('Corpo', '<w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/>'));
    const { config, warnings } = await generate(await buildDocx({ body }));
    expect(config.typography.bodyFontId).toBe('system:Calibri');
    expect(warnings.filter((w) => w.includes('"Aptos"'))).toHaveLength(1);
  });

  it('keeps custom paper sizes and two or more columns', async () => {
    const section = '<w:sectPr><w:pgSz w:w="9638" w:h="13606"/><w:cols w:num="2" w:space="340" w:sep="1"/></w:sectPr>';
    const { config } = await generate(await buildDocx({ section }));
    expect(config.page).toMatchObject({ size: 'custom', customWidthMm: 170, customHeightMm: 240 });
    expect(config.columns).toMatchObject({ count: 2, mode: 'native', gapMm: 6, ruleWidthPt: 0.4 });
    expect(config.headerFooter.headerEnabled).toBe(false);
  });

  it('rejects files that are not Word packages and XML with a DOCTYPE', async () => {
    await expect(analyzeDocx(new TextEncoder().encode('not a zip'))).rejects.toThrow('not a readable');
    const bomb = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><w:styles/>';
    await expect(analyzeDocx(await buildDocx({ styles: bomb }))).rejects.toThrow('DOCTYPE');
  });
});
