# Servidor MCP do Document Artisan

Lê um `.docx`, identifica os padrões de formatação e gera um `TemplateConfig` inicial.

## Instalação

```bash
npm install
npm run mcp:build
claude mcp add document-artisan -- node /caminho/do/repo/dist-mcp/server.js
```

## Ferramentas

| Ferramenta | O que faz |
|---|---|
| `analyze_docx` | Só leitura: página, tipografia, títulos, cabeçalho/rodapé, legendas, tabelas, listas |
| `generate_template_from_docx` | Grava o `.json` e copia os logos para `workspace-assets` |
| `export_latex_project` | Gera `.cls`/`.sty`, `metadata.tex`, `main.tex` e assets a partir de um `.json` |

Fluxo no app: **Exportar > Importar (.json)**. Os logos referenciados são recarregados de
`workspace-assets/logos/`.

## Arquivos

- Pasta: `app_data_dir/workspace-assets/` do Tauri (no Windows,
  `%APPDATA%\com.documentartisan.studio\workspace-assets`). `DOCUMENT_ARTISAN_WORKSPACE` a substitui.
- O `manifest.json` do app não é alterado pelo servidor.
- Arquivos com conteúdo diferente só são sobrescritos com `overwrite: true`.

## Limites

- Usa a configuração de página da última seção do documento.
- Apenas imagens PNG/JPG de cabeçalho e rodapé viram logos; fontes embutidas não são extraídas.
- Capa e folha de rosto não são reconstruídas a partir do conteúdo; use o tipo `monograph` e preencha no app.
- Revise os `warnings` retornados antes de compilar.
