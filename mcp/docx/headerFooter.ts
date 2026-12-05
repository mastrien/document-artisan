import { HeaderFooterToken, LogoSlot } from '../../src/types/template';
import { DocxPackage, Relationship } from './docxPackage';
import { Paragraph, readParagraph, Segment } from './paragraphs';
import { RunProps, BorderProps } from './properties';
import { StyleSheet } from './styles';
import { dominant, emuToMm } from './units';
import { descendantsOf } from './xmlTree';

export interface HeaderFooterZone {
  token: HeaderFooterToken;
  customText: string;
}

export interface BandImage {
  slot: LogoSlot;
  partPath: string;
  heightMm: number;
}

export interface HeaderFooterBand {
  zones: Record<LogoSlot, HeaderFooterZone>;
  images: BandImage[];
  run: RunProps;
  rule?: BorderProps;
  isEmpty: boolean;
}

const SLOTS: LogoSlot[] = ['left', 'center', 'right'];

const FIELD_TOKENS: Record<string, HeaderFooterToken> = {
  PAGE: 'page',
  NUMPAGES: 'pageOfTotal',
  SECTIONPAGES: 'pageOfTotal',
  TITLE: 'title',
  AUTHOR: 'author',
  DATE: 'date',
  TIME: 'date',
  STYLEREF: 'section',
};

function initialSlot(paragraph: Paragraph): LogoSlot {
  const align = paragraph.props.align;
  return align === 'center' || align === 'right' ? align : 'left';
}

/** Splits a paragraph into the left / center / right areas it visually occupies. */
function splitIntoSlots(paragraph: Paragraph): Record<LogoSlot, Segment[]> {
  const slots: Record<LogoSlot, Segment[]> = { left: [], center: [], right: [] };
  const stops = paragraph.props.tabStops ?? [];
  const tabCount = paragraph.segments.filter((s) => s.kind === 'tab').length;
  let current: LogoSlot = tabCount > 0 ? 'left' : initialSlot(paragraph);
  let tabIndex = 0;

  for (const segment of paragraph.segments) {
    if (segment.kind !== 'tab') {
      slots[current].push(segment);
      continue;
    }
    // Without declared stops, the last tab leads to the right edge and an earlier one to the center.
    const fallback: LogoSlot = tabIndex === tabCount - 1 ? 'right' : 'center';
    const declared = segment.align ?? stops[tabIndex]?.align;
    current = declared === 'center' || declared === 'right' || declared === 'left' ? declared : fallback;
    tabIndex += 1;
  }
  return slots;
}

function zoneFromLines(lines: Segment[][]): HeaderFooterZone {
  const segments = lines.flat();
  const fields = segments.flatMap((s) => (s.kind === 'field' ? [s.field] : []));
  const text = lines
    .map((line) => line.map((s) => (s.kind === 'text' ? s.text : '')).join('').trim())
    .filter(Boolean)
    .join('\n');

  // A page counter wins over its surrounding words ("Page 3 of 10" is one token).
  if (fields.includes('NUMPAGES') || fields.includes('SECTIONPAGES')) {
    return { token: 'pageOfTotal', customText: '' };
  }
  if (fields.includes('PAGE')) return { token: 'page', customText: '' };
  const known = fields.map((field) => FIELD_TOKENS[field]).find(Boolean);
  if (known) return { token: known, customText: '' };
  return text ? { token: 'custom', customText: text } : { token: 'empty', customText: '' };
}

export async function readHeaderFooterBand(
  docx: DocxPackage,
  relationships: Relationship[],
  relationshipId: string | undefined,
  styles: StyleSheet
): Promise<HeaderFooterBand | undefined> {
  const part = relationships.find((rel) => rel.id === relationshipId)?.target;
  if (!part) return undefined;
  const root = await docx.readXml(part);
  if (!root) return undefined;

  const paragraphs = descendantsOf(root, 'w:p').map((p) => readParagraph(p, styles));
  const partRelationships = await docx.relationshipsOf(part);
  const lines: Record<LogoSlot, Segment[][]> = { left: [], center: [], right: [] };
  const images: BandImage[] = [];

  for (const paragraph of paragraphs) {
    const slots = splitIntoSlots(paragraph);
    for (const slot of SLOTS) {
      lines[slot].push(slots[slot]);
      for (const segment of slots[slot]) {
        if (segment.kind !== 'image') continue;
        const target = partRelationships.find((rel) => rel.id === segment.relationshipId)?.target;
        if (target) images.push({ slot, partPath: target, heightMm: emuToMm(segment.heightEmu) });
      }
    }
  }

  const zones = {
    left: zoneFromLines(lines.left),
    center: zoneFromLines(lines.center),
    right: zoneFromLines(lines.right),
  };
  const textRuns = paragraphs.flatMap((p) =>
    p.segments.flatMap((s) =>
      s.kind === 'text' || s.kind === 'field'
        ? [{ value: s.run, weight: s.kind === 'text' ? s.text.length : 1 }]
        : []
    )
  );

  return {
    zones,
    images,
    run: dominant(textRuns) ?? {},
    rule: paragraphs.map((p) => p.props.borderBottom ?? p.props.borderTop).find(Boolean),
    isEmpty: images.length === 0 && SLOTS.every((slot) => zones[slot].token === 'empty'),
  };
}
