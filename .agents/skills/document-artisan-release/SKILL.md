---
name: document-artisan-release
description: >-
  Executa e valida uma nova release do Document Artisan (bump de versão nos manifests e lockfiles,
  PR revisado com skeptical-pr-review, tag vX.Y.Z, monitoramento do workflow Release nas 4 plataformas,
  conferência dos 9 instaladores e publicação opcional no GitHub Releases). Use quando o usuário pedir
  para gerar, preparar, lançar ou publicar uma nova versão/release do repositório.
---

# Release do Document Artisan

Runbook verificado ponta a ponta (validado no lançamento da `v0.2.0`) para lançar novas versões do Document Artisan usando `.github/workflows/release.yml` e `.github/workflows/build-check.yml`.

## 1. Alinhar versão e modo de publicação

Antes de alterar arquivos, confira o estado atual do repositório e das releases:

```powershell
git checkout main; git pull --ff-only origin main; git status --short
git tag -l
gh release list --limit 10
```

Confirme com o usuário se ainda não estiver explícito:
1. **Número da versão** (`vX.Y.Z`, ex.: `v0.3.0`).
2. **Publicação:** manter o rascunho (`draft: true`, padrão do workflow) ou publicar automaticamente (`--draft=false --latest`) assim que todos os instaladores forem anexados.

Não crie tags, não publique releases nem faça merge sem autorização explícita do usuário.

## 2. Atualizar a versão em todos os arquivos

Crie uma branch a partir da `main` atualizada (`chore/release-vX.Y.Z`) e atualize a versão para `X.Y.Z` em:

- `package.json` (`"version"`)
- `package-lock.json` (`"version"` na raiz e em `packages[""].version`)
- `src-tauri/tauri.conf.json` (`"version"`)
- `src-tauri/Cargo.toml` (`[package] version` — **mantenha final de linha LF**, pois o `sed` do job `check-version` no Ubuntu falha se houver `\r`)
- `src-tauri/Cargo.lock` — atualize automaticamente rodando `cargo check --manifest-path src-tauri/Cargo.toml` (ou `cargo test`), nunca edite dependências externas à mão.

> `mcp/createServer.ts` já importa `pkg.version` de `../package.json`; não precisa de edição manual.

Confirme que não restaram referências antigas do app (ignorando crates/pacotes de terceiros nos lockfiles):

```powershell
git grep -Fn "<versão-anterior>" -- package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src/ mcp/
```

## 3. Rodar os gates locais

No Windows, se `node`/`npm` não estiverem no `PATH`, prependa o diretório do `fnm` indicado em `AGENTS.md`:

```powershell
$env:PATH = "C:\Users\G51 Informática\AppData\Roaming\fnm\node-versions\v23.4.0\installation;$env:PATH"
npm run typecheck
npm test
npm run build
npm run mcp:build
```

Valide o backend Rust e o `Cargo.lock` sincronizado (no Windows, execute fora do sandbox se o linker MSVC `link.exe` não for encontrado dentro do sandbox):

```powershell
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Simule a checagem do job `check-version` de `.github/workflows/release.yml` localmente:

```powershell
node -p "require('./package.json').version"
node -p "require('./src-tauri/tauri.conf.json').version"
Select-String -Path src-tauri/Cargo.toml -Pattern '^version = "(.+)"' | Select-Object -First 1
git ls-files --eol src-tauri/Cargo.toml
```

Os três valores precisam ser idênticos a `X.Y.Z`, e `src-tauri/Cargo.toml` precisa estar com `i/lf` no índice Git.

## 4. Abrir PR do bump, revisar e mergear na `main`

1. Faça commit (`chore: bump version to X.Y.Z`), push e abra o PR contra `main`.
2. Aguarde o workflow `Build check` (`.github/workflows/build-check.yml`) concluir verde nas 4 plataformas (`macos-latest` `aarch64` e `x86_64`, `ubuntu-22.04`, `windows-latest`) e confirme nos logs que os artefatos já saem com `X.Y.Z`.
3. Execute a skill `skeptical-pr-review` no PR do bump.
4. Faça squash-merge travando no SHA revisado e atualize a `main` local:

```powershell
gh pr merge <N> --squash --delete-branch --match-head-commit <sha>
git checkout main; git pull --ff-only origin main
```

## 5. Criar a tag `vX.Y.Z` e acompanhar o workflow `Release`

Crie a tag anotada exatamente no commit mergeado da `main` e envie:

```powershell
git tag -a vX.Y.Z -m "Document Artisan vX.Y.Z"
git push origin vX.Y.Z
```

Encontre o run disparado em `.github/workflows/release.yml` e acompanhe até o fim sem polling manual:

```powershell
gh run list --workflow=release.yml --limit 3 --json databaseId,headBranch,headSha,status,conclusion,url
gh run watch <run-id> --exit-status
```

Confirme os 5 jobs verdes:
- `check-version`
- `publish-tauri (ubuntu-22.04)`
- `publish-tauri (windows-latest)`
- `publish-tauri (macos-latest, --target aarch64-apple-darwin)`
- `publish-tauri (macos-latest, --target x86_64-apple-darwin)`

## 6. Auditar os assets do rascunho e finalizar a release

Liste todas as releases via API para detectar eventual duplicação de rascunho (condição de corrida rara de matriz paralela no `tauri-action`) e conferir todos os instaladores anexados:

```powershell
gh api repos/mastrien/document-artisan/releases --jq '.[] | {id, tag_name, name, draft, assets: [.assets[] | {name, size}]}'
```

Checklist obrigatório antes de publicar:
- Existe **exatamente 1** release para `vX.Y.Z`.
- Todos os **9 assets** esperados estão anexados e com tamanho não nulo:
  - Windows (`x64`): `Document.Artisan_X.Y.Z_x64-setup.exe`, `Document.Artisan_X.Y.Z_x64_en-US.msi`
  - macOS (`aarch64`): `Document.Artisan_X.Y.Z_aarch64.dmg`, `Document.Artisan_X.Y.Z_aarch64.app.tar.gz`
  - macOS (`x64`): `Document.Artisan_X.Y.Z_x64.dmg`, `Document.Artisan_X.Y.Z_x64.app.tar.gz`
  - Linux (`x86_64`): `Document.Artisan_X.Y.Z_amd64.AppImage`, `Document.Artisan_X.Y.Z_amd64.deb`, `Document.Artisan-X.Y.Z-1.x86_64.rpm`

Monte as release notes a partir de `git log <tag-anterior>..vX.Y.Z --oneline` gravando em um arquivo temporário (na pasta scratch — evite `--notes` inline no PowerShell, que interpreta crases como escape).

Atualize o rascunho (ou publique, se autorizado pelo usuário):

```powershell
# Apenas atualizar notas mantendo rascunho:
gh release edit vX.Y.Z --title "Document Artisan vX.Y.Z" --notes-file "<caminho-das-notas.md>"

# Atualizar notas e publicar como latest:
gh release edit vX.Y.Z --draft=false --latest --title "Document Artisan vX.Y.Z" --notes-file "<caminho-das-notas.md>"
```

Valide o estado final da release (atenção: `gh release view --json` **não** possui campo `isLatest`; use os campos abaixo):

```powershell
gh release view vX.Y.Z --json tagName,name,isDraft,isPrerelease,publishedAt,url --jq '{tagName,name,isDraft,isPrerelease,publishedAt,url}'
gh release view vX.Y.Z --json assets --jq '.assets | length'
```

## 7. Resolução de problemas comuns

- **Falha no `check-version`:** confirme paridade entre tag `vX.Y.Z`, `package.json`, `src-tauri/tauri.conf.json` e `src-tauri/Cargo.toml` (com EOL LF). Corrija via PR na `main`, remova a tag antiga (`git push --delete origin vX.Y.Z; git tag -d vX.Y.Z`) e crie a tag novamente no commit corrigido.
- **Falha em apenas 1 plataforma da matriz:** rode `gh run rerun <run-id> --failed` e acompanhe com `gh run watch <run-id> --exit-status` antes de publicar.
- **Dois rascunhos criados para a mesma tag:** `gh release upload` e `gh release delete` operam por tag (não por `id` numérico), então baixe os assets faltantes do rascunho duplicado, apague o rascunho duplicado pelo `id` (`gh api -X DELETE repos/mastrien/document-artisan/releases/<id-duplicado>`) ou pela interface web do GitHub, e só então suba os assets no rascunho remanescente com `gh release upload vX.Y.Z <arquivos>` antes de tirar de `draft`.
- **Erro `Resource not accessible by integration`:** verifique em *Settings → Actions → General → Workflow permissions* se o repositório permite `Read and write permissions` (o workflow já declara `permissions: contents: write` no job `publish-tauri`).
- **Comandos `gh` ou `git push`/escrita em `.git/` no Windows:** em ambientes com sandbox restrito, comandos que acessam rede, credenciais do `gh` ou locks em `.git/` precisam rodar fora do sandbox.
