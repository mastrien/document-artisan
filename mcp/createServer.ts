import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import pkg from '../package.json';
import { analyzeDocxFile, exportLatexProject, generateTemplateFromDocxFile } from './tools';

async function respond(work: () => Promise<unknown>) {
  try {
    const result = await work();
    return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { content: [{ type: 'text' as const, text: message }], isError: true };
  }
}

const docxPath = z.string().min(1).describe('Absolute path to a .docx file');

export function createServer(): McpServer {
  const server = new McpServer({ name: 'document-artisan', version: pkg.version });

  server.registerTool(
    'analyze_docx',
    {
      title: 'Analyze DOCX formatting patterns',
      description:
        'Reads a .docx and reports page setup, typography, headings, headers/footers, captions, tables, lists and other formatting patterns. Writes nothing.',
      inputSchema: { docxPath },
      annotations: { readOnlyHint: true },
    },
    (args) => respond(() => analyzeDocxFile(args))
  );

  server.registerTool(
    'generate_template_from_docx',
    {
      title: 'Generate an initial template config from a DOCX',
      description:
        'Creates a Document Artisan TemplateConfig JSON from a .docx and copies header/footer logos into the app workspace-assets folder.',
      inputSchema: {
        docxPath,
        slug: z.string().optional().describe('Class/package name; defaults to the file name'),
        documentType: z.enum(['article', 'monograph', 'report', 'book']).optional(),
        configPath: z.string().optional().describe('Where to write the JSON; defaults to workspace-assets/mcp/'),
        overwrite: z.boolean().optional(),
      },
    },
    (args) => respond(() => generateTemplateFromDocxFile(args))
  );

  server.registerTool(
    'export_latex_project',
    {
      title: 'Export a template config as a LaTeX project',
      description: 'Writes the .cls/.sty, metadata.tex, main.tex and assets for a TemplateConfig JSON.',
      inputSchema: {
        configPath: z.string().min(1),
        outputDir: z.string().min(1),
        overwrite: z.boolean().optional(),
      },
    },
    (args) => respond(() => exportLatexProject(args))
  );

  return server;
}
