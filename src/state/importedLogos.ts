import { HeaderFooterLogoConfig, TemplateConfig } from '../types/template';
import { arrayBufferToDataUrl, mimeTypeForLogoFile, PersistedAssetManifest } from './assetStore';

type LogoSlots = Partial<Pick<TemplateConfig['headerFooter'], 'headerLogo' | 'footerLogo'>>;

export function logoAssetKey(fileName: string): string {
  return `logos/${fileName}`;
}

/** Reattaches the bytes of enabled logos that exist in local asset storage. */
export async function hydrateImportedLogos(
  headerFooter: TemplateConfig['headerFooter'],
  loadAsset: (assetKey: string) => Promise<ArrayBuffer | null>
): Promise<LogoSlots> {
  const found: LogoSlots = {};
  for (const slot of ['headerLogo', 'footerLogo'] as const) {
    const logo: HeaderFooterLogoConfig = headerFooter[slot];
    if (!logo.enabled || !logo.fileName) continue;
    const buffer = await loadAsset(logoAssetKey(logo.fileName));
    if (!buffer) continue;
    const dataUrl = arrayBufferToDataUrl(buffer, mimeTypeForLogoFile(logo.fileName));
    found[slot] = { ...logo, buffer, dataUrl };
  }
  return found;
}

/** Records restored logos without touching the fonts or the other logo already persisted. */
export function mergeLogosIntoManifest(
  manifest: PersistedAssetManifest,
  logos: LogoSlots
): PersistedAssetManifest {
  const merged = { ...manifest };
  for (const slot of ['headerLogo', 'footerLogo'] as const) {
    const fileName = logos[slot]?.fileName;
    if (!fileName) continue;
    merged[slot] = {
      fileName,
      assetKey: logoAssetKey(fileName),
      mimeType: mimeTypeForLogoFile(fileName),
    };
  }
  return merged;
}
