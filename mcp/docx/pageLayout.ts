import { PAPER_SPECS } from '../../src/data/fonts';
import { PaperSize } from '../../src/types/template';
import { clamp, twipsToMm } from './units';
import { attrOf, childOf, childrenOf, descendantsOf, numberAttr, toggleOf, XmlElement } from './xmlTree';

export interface PageLayout {
  size: PaperSize;
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
  marginsMm: { top: number; bottom: number; left: number; right: number };
  headerDistanceMm: number;
  footerDistanceMm: number;
  twoside: boolean;
  columns: { count: 1 | 2 | 3; gapMm: number; separator: boolean };
  differentFirstPage: boolean;
  headerParts: { default?: string; first?: string };
  footerParts: { default?: string; first?: string };
}

const MATCHABLE_SIZES: PaperSize[] = ['a4', 'a5', 'letter', 'legal', 'b5', 'trade6x9'];

export function matchPaperSize(widthMm: number, heightMm: number): PaperSize {
  const short = Math.min(widthMm, heightMm);
  const long = Math.max(widthMm, heightMm);
  return (
    MATCHABLE_SIZES.find((size) => {
      const spec = PAPER_SPECS[size];
      return Math.abs(spec.widthMm - short) <= 1.5 && Math.abs(spec.heightMm - long) <= 1.5;
    }) ?? 'custom'
  );
}

function referencedParts(section: XmlElement | undefined, name: string) {
  const parts: { default?: string; first?: string } = {};
  for (const reference of childrenOf(section, name)) {
    const type = attrOf(reference, 'w:type') ?? 'default';
    if (type === 'default' || type === 'first') parts[type] = attrOf(reference, 'r:id');
  }
  return parts;
}

export function readPageLayout(
  body: XmlElement,
  settings: XmlElement | undefined,
  warnings: string[]
): PageLayout {
  const sections = descendantsOf(body, 'w:sectPr');
  const section = childOf(body, 'w:sectPr') ?? sections[sections.length - 1];
  if (sections.length > 1) {
    warnings.push(
      `The document has ${sections.length} sections; only the page setup of the final one is used.`
    );
  }
  // Word inherits headers from earlier sections when a section declares none.
  const withReferences = (name: string) =>
    childrenOf(section, name).length > 0
      ? section
      : [...sections].reverse().find((s) => childrenOf(s, name).length > 0);

  const pageSize = childOf(section, 'w:pgSz');
  const widthMm = twipsToMm(numberAttr(pageSize, 'w:w') ?? 11906);
  const heightMm = twipsToMm(numberAttr(pageSize, 'w:h') ?? 16838);
  const margins = childOf(section, 'w:pgMar');
  const margin = (name: string, fallback: number) =>
    twipsToMm(Math.abs(numberAttr(margins, name) ?? fallback));

  const columns = childOf(section, 'w:cols');
  const requested = numberAttr(columns, 'w:num') ?? 1;
  if (requested > 3) warnings.push(`${requested} text columns found; reduced to the supported 3.`);

  return {
    size: matchPaperSize(widthMm, heightMm),
    widthMm,
    heightMm,
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    marginsMm: {
      top: margin('w:top', 1440),
      bottom: margin('w:bottom', 1440),
      left: margin('w:left', 1440) + margin('w:gutter', 0),
      right: margin('w:right', 1440),
    },
    headerDistanceMm: margin('w:header', 720),
    footerDistanceMm: margin('w:footer', 720),
    twoside:
      toggleOf(settings, 'w:mirrorMargins') === true ||
      toggleOf(settings, 'w:evenAndOddHeaders') === true,
    columns: {
      count: clamp(requested, 1, 3) as 1 | 2 | 3,
      gapMm: twipsToMm(numberAttr(columns, 'w:space') ?? 720),
      separator: ['1', 'true', 'on'].includes(attrOf(columns, 'w:sep') ?? ''),
    },
    differentFirstPage: toggleOf(section, 'w:titlePg') === true,
    headerParts: referencedParts(withReferences('w:headerReference'), 'w:headerReference'),
    footerParts: referencedParts(withReferences('w:footerReference'), 'w:footerReference'),
  };
}
