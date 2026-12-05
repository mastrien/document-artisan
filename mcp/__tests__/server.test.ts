import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import tauriConfig from '../../src-tauri/tauri.conf.json';
import { createServer } from '../createServer';
import { APP_IDENTIFIER, resolveInside, resolveWorkspaceAssetsDir } from '../files';
import { buildDocx, PNG_BYTES } from './docxFixture';

let sandbox: string;
let client: Client;
let previousWorkspace: string | undefined;

async function call(name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const body = (result.content as { text: string }[])[0].text;
  return { isError: Boolean(result.isError), body };
}

beforeEach(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'da-mcp-test-'));
  previousWorkspace = process.env.DOCUMENT_ARTISAN_WORKSPACE;
  process.env.DOCUMENT_ARTISAN_WORKSPACE = join(sandbox, 'workspace-assets');
  await writeFile(join(sandbox, 'Modelo.docx'), await buildDocx());
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverSide);
  client = new Client({ name: 'test', version: '0' });
  await client.connect(clientSide);
});

afterEach(async () => {
  await client.close();
  if (previousWorkspace === undefined) delete process.env.DOCUMENT_ARTISAN_WORKSPACE;
  else process.env.DOCUMENT_ARTISAN_WORKSPACE = previousWorkspace;
  await rm(sandbox, { recursive: true, force: true });
});

describe('Document Artisan MCP server', () => {
  it('points at the same workspace folder the Tauri app uses', () => {
    expect(APP_IDENTIFIER).toBe(tauriConfig.identifier);
    expect(resolveWorkspaceAssetsDir({ APPDATA: sandbox }, 'win32')).toBe(
      join(sandbox, 'com.documentartisan.studio', 'workspace-assets')
    );
  });

  it('exposes the three tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'analyze_docx',
      'export_latex_project',
      'generate_template_from_docx',
    ]);
  });

  it('analyzes without writing anything', async () => {
    const { isError, body } = await call('analyze_docx', { docxPath: join(sandbox, 'Modelo.docx') });
    expect(isError).toBe(false);
    expect(JSON.parse(body).suggestedDocumentType).toBe('report');
    expect(await readdir(sandbox)).toEqual(['Modelo.docx']);
  });

  it('generates config and assets, leaving the app manifest untouched, then exports the project', async () => {
    const generated = await call('generate_template_from_docx', { docxPath: join(sandbox, 'Modelo.docx') });
    expect(generated.isError).toBe(false);
    const { configPath, assets, config } = JSON.parse(generated.body);
    const workspace = join(sandbox, 'workspace-assets');
    expect(configPath).toBe(resolve(workspace, 'mcp', 'modelo-studio-config.json'));
    expect(await readFile(assets[0].path)).toEqual(Buffer.from(PNG_BYTES));
    expect((await readdir(workspace)).sort()).toEqual(['logos', 'mcp']);
    expect(await readFile(configPath, 'utf-8')).not.toContain('"buffer"');

    const outputDir = join(sandbox, 'projeto');
    const exported = await call('export_latex_project', { configPath, outputDir });
    expect(exported.isError).toBe(false);
    const files: string[] = JSON.parse(exported.body).files;
    expect(files).toContain(`class-version/assets/${config.headerFooter.headerLogo.fileName}`);
    expect(await readFile(join(outputDir, 'class-version', 'modelo.cls'), 'utf-8')).toContain(
      `{assets/${config.headerFooter.headerLogo.fileName}}`
    );
  });

  it('never replaces edited files unless overwrite is requested', async () => {
    const docxPath = join(sandbox, 'Modelo.docx');
    const first = JSON.parse((await call('generate_template_from_docx', { docxPath })).body);
    await writeFile(first.configPath, '{"documentType":"article","edited":true}');

    const refused = await call('generate_template_from_docx', { docxPath });
    expect(refused.isError).toBe(true);
    expect(refused.body).toContain('overwrite');
    expect(await readFile(first.configPath, 'utf-8')).toContain('edited');

    const forced = await call('generate_template_from_docx', { docxPath, overwrite: true });
    expect(forced.isError).toBe(false);
  });

  it('refuses configs whose file names would escape the output folder', async () => {
    const configPath = join(sandbox, 'evil.json');
    await writeFile(
      configPath,
      JSON.stringify({
        documentType: 'article',
        modules: { citations: { enabled: true, style: 'abnt', bibFile: '../../fora.bib', abntCiteCase: 'titlecase', referencesTitle: '' } },
      })
    );
    const outputDir = join(sandbox, 'saida');
    const result = await call('export_latex_project', { configPath, outputDir });
    expect(result.isError).toBe(true);
    expect(result.body).toContain('Unsafe file path');
    expect((await readdir(sandbox)).sort()).toEqual(['Modelo.docx', 'evil.json']);
    expect(() => resolveInside(sandbox, 'C:\\Windows\\x')).toThrow('Unsafe');
  });
});
