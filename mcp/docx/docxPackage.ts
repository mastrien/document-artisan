import JSZip from 'jszip';
import { posix } from 'node:path';
import { attrOf, childrenOf, parseXml, XmlElement } from './xmlTree';

export const MAX_DOCX_BYTES = 50 * 1024 * 1024;
const MAX_PART_BYTES = 40 * 1024 * 1024;

export interface Relationship {
  id: string;
  type: string;
  target: string;
}

export interface DocxPackage {
  readXml(partPath: string): Promise<XmlElement | undefined>;
  readBytes(partPath: string): Promise<Uint8Array | undefined>;
  relationshipsOf(partPath: string): Promise<Relationship[]>;
}

// JSZip only exposes the declared size of an entry through this internal field.
function declaredSize(entry: JSZip.JSZipObject): number {
  const data = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
  return data?.uncompressedSize ?? 0;
}

export async function openDocxPackage(bytes: Uint8Array): Promise<DocxPackage> {
  if (bytes.byteLength > MAX_DOCX_BYTES) {
    throw new Error(`DOCX is larger than ${MAX_DOCX_BYTES / 1024 / 1024} MB.`);
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new Error('File is not a readable .docx (zip) package.');
  }
  if (!zip.file('word/document.xml')) {
    throw new Error('File is not a Word document: word/document.xml is missing.');
  }

  const readBytes = async (partPath: string) => {
    const entry = zip.file(partPath);
    if (!entry) return undefined;
    if (declaredSize(entry) > MAX_PART_BYTES) {
      throw new Error(`DOCX part ${partPath} is too large to process.`);
    }
    return entry.async('uint8array');
  };

  const readXml = async (partPath: string) => {
    const content = await readBytes(partPath);
    return content ? parseXml(new TextDecoder().decode(content)) : undefined;
  };

  const relationshipsOf = async (partPath: string) => {
    const relsPath = posix.join(
      posix.dirname(partPath),
      '_rels',
      `${posix.basename(partPath)}.rels`
    );
    const root = await readXml(relsPath);
    return childrenOf(root, 'Relationship')
      .filter((rel) => attrOf(rel, 'TargetMode') !== 'External')
      .map((rel) => {
        const target = attrOf(rel, 'Target') ?? '';
        return {
          id: attrOf(rel, 'Id') ?? '',
          type: (attrOf(rel, 'Type') ?? '').split('/').pop() ?? '',
          target: target.startsWith('/')
            ? target.slice(1)
            : posix.join(posix.dirname(partPath), target),
        };
      });
  };

  return { readBytes, readXml, relationshipsOf };
}
