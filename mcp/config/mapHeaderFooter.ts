import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import { HeaderFooterLogoConfig, TemplateConfig } from '../../src/types/template';
import { DocxAnalysis } from '../docx/analyzeDocx';
import { DocxPackage } from '../docx/docxPackage';
import { BandImage, HeaderFooterBand, HeaderFooterZone } from '../docx/headerFooter';
import { clamp, round } from '../docx/units';

export interface ExtractedAsset {
  role: 'headerLogo' | 'footerLogo';
  fileName: string;
  bytes: Uint8Array;
}

const EMPTY_ZONE: HeaderFooterZone = { token: 'empty', customText: '' };
const LOGO_EXTENSIONS = ['.png', '.jpg', '.jpeg'];

function zonesOf(band: HeaderFooterBand | undefined) {
  return band?.zones ?? { left: EMPTY_ZONE, center: EMPTY_ZONE, right: EMPTY_ZONE };
}

async function extractLogo(
  docx: DocxPackage,
  role: ExtractedAsset['role'],
  images: BandImage[],
  slug: string,
  warnings: string[]
): Promise<{ asset: ExtractedAsset; image: BandImage } | undefined> {
  for (const image of images) {
    const extension = posix.extname(image.partPath).toLowerCase();
    if (!LOGO_EXTENSIONS.includes(extension)) {
      warnings.push(`Image ${posix.basename(image.partPath)} is not PNG/JPG; convert it and upload it in the app.`);
      continue;
    }
    const bytes = await docx.readBytes(image.partPath);
    if (!bytes) continue;
    // The content hash keeps different logos from ever sharing, or overwriting, a file name.
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
    const prefix = role === 'headerLogo' ? 'header' : 'footer';
    return { asset: { role, fileName: `${prefix}-${slug}-${hash}${extension}`, bytes }, image };
  }
  return undefined;
}

export async function mapHeaderFooter(
  docx: DocxPackage,
  analysis: DocxAnalysis,
  base: TemplateConfig['headerFooter'],
  slug: string,
  warnings: string[]
): Promise<{ headerFooter: TemplateConfig['headerFooter']; assets: ExtractedAsset[] }> {
  const { header, footer, firstHeader, firstFooter, layout } = analysis;
  const assets: ExtractedAsset[] = [];

  const logoFor = async (
    role: ExtractedAsset['role'],
    regular: HeaderFooterBand | undefined,
    first: HeaderFooterBand | undefined,
    fallback: HeaderFooterLogoConfig
  ): Promise<HeaderFooterLogoConfig> => {
    const regularImages = regular?.images ?? [];
    const images = regularImages.length > 0 ? regularImages : (first?.images ?? []);
    const found = await extractLogo(docx, role, images, slug, warnings);
    const clean = { ...fallback, enabled: false, fileName: undefined };
    if (!found) return clean;
    if (regularImages.length === 0) {
      warnings.push(`The ${role} appears only on the first page in the DOCX; review it in the app.`);
    }
    assets.push(found.asset);
    const band = regularImages.length > 0 ? regular : first;
    return {
      ...clean,
      enabled: true,
      fileName: found.asset.fileName,
      slot: found.image.slot,
      placement: zonesOf(band)[found.image.slot].token === 'empty' ? 'replaceSlot' : 'beforeText',
      heightMm: clamp(found.image.heightMm || fallback.heightMm, 3, 40),
    };
  };

  const headerLogo = await logoFor('headerLogo', header, firstHeader, base.headerLogo);
  const footerLogo = await logoFor('footerLogo', footer, firstFooter, base.footerLogo);

  const style = (band: HeaderFooterBand | undefined, size: number, color: string) => ({
    size: band?.run.sizePt ?? size,
    bold: band?.run.bold ?? false,
    italic: band?.run.italic ?? false,
    upper: band?.run.caps ?? false,
    color: band?.run.color ?? color,
    rulePt: band?.rule?.widthPt ?? 0,
    ruleColor: band?.rule?.color ?? '#000000',
  });
  const head = style(header, 9, '#000000');
  const foot = style(footer, 9, '#000000');
  const h = zonesOf(header);
  const f = zonesOf(footer);
  const fh = zonesOf(firstHeader);
  const ff = zonesOf(firstFooter);

  const firstIsEmpty = (firstHeader?.isEmpty ?? true) && (firstFooter?.isEmpty ?? true);
  const firstPageMode = !layout.differentFirstPage ? 'same' : firstIsEmpty ? 'empty' : 'custom';
  // Word measures header/footer from the paper edge; LaTeX from the text block.
  const headerSepMm = layout.marginsMm.top - layout.headerDistanceMm - head.size * 0.45;
  const footerSkipMm = layout.marginsMm.bottom - layout.footerDistanceMm;

  return {
    assets,
    headerFooter: {
      ...base,
      headerEnabled: Boolean(header && !header.isEmpty) || headerLogo.enabled,
      headerLeft: h.left.token,
      headerCenter: h.center.token,
      headerRight: h.right.token,
      headerCustomLeft: h.left.customText,
      headerCustomCenter: h.center.customText,
      headerCustomRight: h.right.customText,
      headerFontSizePt: head.size,
      headerBold: head.bold,
      headerItalic: head.italic,
      headerUppercase: head.upper,
      headerColor: head.color,
      headerRulePt: head.rulePt,
      headerRuleColor: head.ruleColor,
      headerRuleStyle: 'solid',
      headerBgEnabled: false,
      headerSepMm: round(clamp(headerSepMm, 2, 20), 1),
      headHeightMm: 0,
      headerLogo,
      footerEnabled: Boolean(footer && !footer.isEmpty) || footerLogo.enabled,
      footerLeft: f.left.token,
      footerCenter: f.center.token,
      footerRight: f.right.token,
      footerCustomLeft: f.left.customText,
      footerCustomCenter: f.center.customText,
      footerCustomRight: f.right.customText,
      footerFontSizePt: foot.size,
      footerBold: foot.bold,
      footerItalic: foot.italic,
      footerUppercase: foot.upper,
      footerColor: foot.color,
      footerRulePt: foot.rulePt,
      footerRuleColor: foot.ruleColor,
      footerRuleStyle: 'solid',
      footerBgEnabled: false,
      footerSkipMm: round(clamp(footerSkipMm, 3, 30), 1),
      footerLogo,
      firstPageMode,
      suppressFirstPage: firstPageMode === 'empty',
      firstPage: {
        headerEnabled: Boolean(firstHeader && !firstHeader.isEmpty),
        headerLeft: fh.left.token,
        headerCenter: fh.center.token,
        headerRight: fh.right.token,
        headerCustomLeft: fh.left.customText,
        headerCustomCenter: fh.center.customText,
        headerCustomRight: fh.right.customText,
        showHeaderLogo: (firstHeader?.images.length ?? 0) > 0,
        showHeaderRule: Boolean(firstHeader?.rule),
        footerEnabled: Boolean(firstFooter && !firstFooter.isEmpty),
        footerLeft: ff.left.token,
        footerCenter: ff.center.token,
        footerRight: ff.right.token,
        footerCustomLeft: ff.left.customText,
        footerCustomCenter: ff.center.customText,
        footerCustomRight: ff.right.customText,
        showFooterLogo: (firstFooter?.images.length ?? 0) > 0,
        showFooterRule: Boolean(firstFooter?.rule),
      },
    },
  };
}
