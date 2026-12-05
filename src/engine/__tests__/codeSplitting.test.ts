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

// Subpaths ('pdfjs-dist/build/pdf.mjs') and bare side-effect imports pull the package in too.
function importsStatically(code: string, pkg: string): boolean {
  const specifier = `['"]${pkg}(?:/[^'"]*)?['"]`;
  return new RegExp(
    `^(?:import|export)\\s+(?!type\\s)(?:[^;'"]*?\\sfrom\\s+)?${specifier}`,
    'm'
  ).test(code);
}

describe('code splitting', () => {
  it.each([
    "import JSZip from 'jszip';",
    "import 'jszip';",
    "import {\n  loadAsync,\n} from 'jszip';",
    "import min from 'jszip/dist/jszip.min.js';",
    "export * from 'jszip';",
  ])('detects the static form %j', (code) => {
    expect(importsStatically(code, 'jszip')).toBe(true);
  });

  it.each([
    "import type JSZip from 'jszip';",
    "const { default: JSZip } = await import('jszip');",
    "type Module = typeof import('jszip');",
    "import other from 'jszip-utils';",
  ])('allows %j', (code) => {
    expect(importsStatically(code, 'jszip')).toBe(false);
  });

  it.each(LAZY_ONLY_PACKAGES)('never imports %s statically, so it stays out of startup', (pkg) => {
    const offenders = Object.entries(sources)
      .filter(([, code]) => importsStatically(code, pkg))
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
