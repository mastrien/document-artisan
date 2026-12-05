import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../data/presets';
import { hydrateImportedLogos, mergeLogosIntoManifest } from '../importedLogos';
import { sanitizeStoredConfig } from '../sanitizeStoredConfig';

function importedHeaderFooter() {
  const { headerFooter } = DEFAULT_CONFIG;
  return sanitizeStoredConfig({
    headerFooter: {
      ...headerFooter,
      headerLogo: { ...headerFooter.headerLogo, enabled: true, fileName: 'header-x-1234abcd.png' },
      footerLogo: { ...headerFooter.footerLogo, enabled: false, fileName: 'unused.png' },
    },
  }).headerFooter;
}

describe('logos referenced by an imported config', () => {
  it('reattaches the bytes of enabled logos found in local assets', async () => {
    const requested: string[] = [];
    const logos = await hydrateImportedLogos(importedHeaderFooter(), async (key) => {
      requested.push(key);
      return new Uint8Array([137, 80, 78, 71]).buffer;
    });
    expect(requested).toEqual(['logos/header-x-1234abcd.png']);
    expect(logos.headerLogo?.dataUrl).toBe('data:image/png;base64,iVBORw==');
    expect(logos.headerLogo?.buffer?.byteLength).toBe(4);
    expect(logos.footerLogo).toBeUndefined();
  });

  it('ignores logos whose asset is missing', async () => {
    expect(await hydrateImportedLogos(importedHeaderFooter(), async () => null)).toEqual({});
  });

  it('adds restored logos to the manifest without discarding persisted fonts', async () => {
    const logos = await hydrateImportedLogos(importedHeaderFooter(), async () => new ArrayBuffer(1));
    const customFonts = [{ id: 'custom:a', familyName: 'A', variants: {} }];
    const footerLogo = { fileName: 'kept.png', assetKey: 'logos/kept.png', mimeType: 'image/png' };
    const manifest = mergeLogosIntoManifest({ customFonts, footerLogo }, logos);
    expect(manifest.customFonts).toBe(customFonts);
    expect(manifest.footerLogo).toBe(footerLogo);
    expect(manifest.headerLogo?.assetKey).toBe('logos/header-x-1234abcd.png');
  });
});
