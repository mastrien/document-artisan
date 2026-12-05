import { ParagraphProps, readParagraphProps, readRunProps, RunProps } from './properties';
import { StyleSheet } from './styles';
import { attrOf, childOf, XmlElement } from './xmlTree';

export type Segment =
  | { kind: 'text'; text: string; run: RunProps }
  | { kind: 'field'; field: string; run: RunProps }
  /** `align` is only known up front for absolute position tabs (w:ptab). */
  | { kind: 'tab'; align?: string }
  | { kind: 'image'; relationshipId: string; heightEmu: number };

export interface Paragraph {
  styleName: string;
  props: ParagraphProps;
  segments: Segment[];
  text: string;
  /** Effective run properties of the longest text segment. */
  run: RunProps;
}

interface FieldState {
  depth: number;
  instruction: string;
}

function fieldName(instruction: string): string {
  return instruction.trim().split(/\s+/)[0]?.toUpperCase() ?? '';
}

function findImage(drawing: XmlElement): Segment | undefined {
  const stack = [drawing];
  let relationshipId: string | undefined;
  let heightEmu = 0;
  while (stack.length > 0) {
    const element = stack.pop()!;
    if (element.name === 'a:blip') relationshipId ??= attrOf(element, 'r:embed');
    if (element.name === 'v:imagedata') relationshipId ??= attrOf(element, 'r:id');
    if (element.name === 'wp:extent') heightEmu = Number(attrOf(element, 'cy') ?? 0);
    stack.push(...element.children);
  }
  return relationshipId ? { kind: 'image', relationshipId, heightEmu } : undefined;
}

export function readParagraph(element: XmlElement, styles: StyleSheet): Paragraph {
  const pPr = childOf(element, 'w:pPr');
  const style = styles.resolve(attrOf(childOf(pPr, 'w:pStyle'), 'w:val'));
  const segments: Segment[] = [];
  const field: FieldState = { depth: 0, instruction: '' };

  const readRun = (run: XmlElement) => {
    const rPr = childOf(run, 'w:rPr');
    const characterStyle = attrOf(childOf(rPr, 'w:rStyle'), 'w:val');
    const props: RunProps = {
      ...style.run,
      ...(characterStyle ? styles.resolve(characterStyle).run : {}),
      ...readRunProps(rPr, styles.theme),
    };
    for (const node of run.children) {
      if (node.name === 'w:fldChar') {
        const type = attrOf(node, 'w:fldCharType');
        if (type === 'begin') field.depth += 1;
        // The cached result between "separate" and "end" is replaced by the field itself.
        if (type === 'separate' || (type === 'end' && field.instruction)) {
          segments.push({ kind: 'field', field: fieldName(field.instruction), run: props });
          field.instruction = '';
        }
        if (type === 'end') field.depth = Math.max(0, field.depth - 1);
      } else if (node.name === 'w:instrText') {
        field.instruction += node.text;
      } else if (field.depth > 0) {
        continue;
      } else if (node.name === 'w:t') {
        segments.push({ kind: 'text', text: node.text, run: props });
      } else if (node.name === 'w:tab' || node.name === 'w:ptab') {
        segments.push({ kind: 'tab', align: attrOf(node, 'w:alignment') });
      } else if (['w:drawing', 'w:pict', 'mc:AlternateContent'].includes(node.name)) {
        const image = findImage(node);
        if (image) segments.push(image);
      }
    }
  };

  const walk = (parent: XmlElement) => {
    for (const node of parent.children) {
      if (node.name === 'w:r') {
        readRun(node);
      } else if (node.name === 'w:fldSimple') {
        segments.push({
          kind: 'field',
          field: fieldName(attrOf(node, 'w:instr') ?? ''),
          run: style.run,
        });
      } else if (['w:hyperlink', 'w:ins', 'w:smartTag', 'w:sdt', 'w:sdtContent'].includes(node.name)) {
        walk(node);
      }
    }
  };
  walk(element);

  const textSegments = segments.filter((s) => s.kind === 'text');
  const longest = [...textSegments].sort((a, b) => b.text.length - a.text.length)[0];
  return {
    styleName: style.name,
    props: { ...style.paragraph, ...readParagraphProps(pPr) },
    segments,
    text: textSegments.map((s) => s.text).join(''),
    run: longest?.run ?? style.run,
  };
}

/** Paragraphs in reading order, including those inside content controls but not inside tables. */
export function readBodyParagraphs(body: XmlElement, styles: StyleSheet): Paragraph[] {
  return body.children.flatMap((node) => {
    if (node.name === 'w:p') return [readParagraph(node, styles)];
    if (node.name === 'w:sdt' || node.name === 'w:sdtContent') {
      return readBodyParagraphs(node, styles);
    }
    return [];
  });
}
