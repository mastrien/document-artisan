/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../data/presets';
import { generateProjectBundle, sanitizeSlug } from '../latexGenerator';
import { buildTemplateZip } from '../zipExporter';

const sources = import.meta.glob<string>(['../../**/*.{ts,tsx}', '!../../**/__tests__/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const LAZY_ONLY_PACKAGES = ['jszip', 'pdfjs-dist'];

describe('code splitting', () => {
  it.each(LAZY_ONLY_PACKAGES)('never imports %s statically, so it stays out of startup', (pkg) => {
    const staticImport = new RegExp(`^import\\s+(?!type\\s)[^;]*?from\\s+['"]${pkg}['"]`, 'm');
    const offenders = Object.entries(sources)
      .filter(([, code]) => staticImport.test(code))
      .map(([path]) => path);

    expect(Object.keys(sources).length).toBeGreaterThan(20);
    expect(offenders).toEqual([]);
  });

  it('still packages every generated file through the lazily loaded JSZip', async () => {
    const config = PRESETS[0].config;
    const root = `${sanitizeSlug(config.templateSlug)}-latex-template/`;

    const zip = await buildTemplateZip(config);
    const packaged = Object.values(zip.files)
      .filter((entry) => !entry.dir)
      .map((entry) => entry.name);

    const expected = generateProjectBundle(config).map((file) => root + file.path);
    expect(packaged.sort()).toEqual(expected.sort());
  });
});
