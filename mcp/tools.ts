import { readFile, stat } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { generateProjectBundle } from '../src/engine/latexGenerator';
import { sanitizeStoredConfig } from '../src/state/sanitizeStoredConfig';
import { TemplateConfig } from '../src/types/template';
import { buildTemplateFromDocx, PaperDocumentType, slugFromName, suggestDocumentType } from './config/buildTemplateConfig';
import { analyzeDocx } from './docx/analyzeDocx';
import { MAX_DOCX_BYTES } from './docx/docxPackage';
import { exists, resolveInside, resolveWorkspaceAssetsDir, writeWithoutClobber } from './files';

async function readDocx(docxPath: string): Promise<Uint8Array> {
  if (extname(docxPath).toLowerCase() !== '.docx') {
    throw new Error('Only .docx files are supported.');
  }
  const info = await stat(resolve(docxPath));
  if (info.size > MAX_DOCX_BYTES) throw new Error('DOCX file is too large.');
  return readFile(resolve(docxPath));
}

export async function analyzeDocxFile(args: { docxPath: string }) {
  const analysis = await analyzeDocx(await readDocx(args.docxPath));
  return { suggestedDocumentType: suggestDocumentType(analysis), ...analysis };
}

export async function generateTemplateFromDocxFile(args: {
  docxPath: string;
  slug?: string;
  documentType?: PaperDocumentType;
  configPath?: string;
  overwrite?: boolean;
}) {
  const slug = slugFromName(args.slug ?? basename(args.docxPath, extname(args.docxPath)));
  const { config, assets, warnings } = await buildTemplateFromDocx(await readDocx(args.docxPath), {
    slug,
    documentType: args.documentType,
  });
  const workspace = resolveWorkspaceAssetsDir();
  const configPath = resolve(args.configPath ?? join(workspace, 'mcp', `${slug}-studio-config.json`));
  // Check the config first so a refusal does not leave assets behind.
  const serialized = `${JSON.stringify(config, null, 2)}\n`;
  await writeWithoutClobber(configPath, serialized, args.overwrite);

  // The app's manifest.json is deliberately left alone: importing the config restores the logos.
  const savedAssets = [];
  for (const asset of assets) {
    const path = resolveInside(workspace, `logos/${asset.fileName}`);
    await writeWithoutClobber(path, asset.bytes);
    savedAssets.push({ role: asset.role, fileName: asset.fileName, path });
  }

  return {
    configPath,
    workspaceAssetsDir: workspace,
    assets: savedAssets,
    warnings,
    config,
    nextStep: 'Import the JSON in Document Artisan (Export > Import .json), or call export_latex_project.',
  };
}

async function loadConfig(configPath: string): Promise<TemplateConfig> {
  const parsed: unknown = JSON.parse(await readFile(resolve(configPath), 'utf-8'));
  if (typeof parsed !== 'object' || parsed === null || !('documentType' in parsed)) {
    throw new Error('The file is not a Document Artisan template config.');
  }
  return sanitizeStoredConfig(parsed as Partial<TemplateConfig>);
}

async function attachLogos(config: TemplateConfig, warnings: string[]): Promise<void> {
  const logos = resolve(resolveWorkspaceAssetsDir(), 'logos');
  for (const slot of ['headerLogo', 'footerLogo'] as const) {
    const logo = config.headerFooter[slot];
    if (!logo.enabled || !logo.fileName) continue;
    // The file name is interpolated into LaTeX and into paths, so only plain names pass.
    if (!/^[\p{L}\p{N}._-]+$/u.test(logo.fileName)) {
      throw new Error(`Unsafe logo file name in config: ${logo.fileName}`);
    }
    const path = resolveInside(logos, logo.fileName);
    if (!(await exists(path))) {
      warnings.push(`Logo ${logo.fileName} was not found in workspace assets; a placeholder is used.`);
      continue;
    }
    const bytes = await readFile(path);
    config.headerFooter[slot] = {
      ...logo,
      buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    };
  }
}

export async function exportLatexProject(args: {
  configPath: string;
  outputDir: string;
  overwrite?: boolean;
}) {
  const config = await loadConfig(args.configPath);
  const warnings: string[] = [];
  await attachLogos(config, warnings);

  const outputDir = resolve(args.outputDir);
  const files = generateProjectBundle(config).map((file) => ({
    ...file,
    target: resolveInside(outputDir, file.path),
  }));
  if (!args.overwrite) {
    for (const file of files) {
      if (await exists(file.target)) {
        throw new Error(`${file.target} already exists; pass overwrite: true to replace files.`);
      }
    }
  }
  for (const file of files) {
    const content = typeof file.content === 'string' ? file.content : new Uint8Array(file.content);
    await writeWithoutClobber(file.target, content, args.overwrite);
  }
  return { outputDir, engine: config.engine, files: files.map((f) => f.path), warnings };
}
