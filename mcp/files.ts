import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

// Must match `identifier` in src-tauri/tauri.conf.json: Tauri derives app_data_dir from it.
export const APP_IDENTIFIER = 'com.documentartisan.studio';

export function resolveWorkspaceAssetsDir(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string {
  if (env.DOCUMENT_ARTISAN_WORKSPACE) return resolve(env.DOCUMENT_ARTISAN_WORKSPACE);
  const dataDir =
    platform === 'win32'
      ? (env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'))
      : platform === 'darwin'
        ? join(homedir(), 'Library', 'Application Support')
        : (env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'));
  return join(dataDir, APP_IDENTIFIER, 'workspace-assets');
}

/** Joins a relative path to a root and refuses anything that would land outside of it. */
export function resolveInside(root: string, relativePath: string): string {
  const target = resolve(root, relativePath);
  const back = relative(resolve(root), target);
  if (!back || back.startsWith('..') || isAbsolute(back) || relativePath.includes(':')) {
    throw new Error(`Unsafe file path: ${relativePath}`);
  }
  return target;
}

async function readIfPresent(path: string): Promise<Buffer | undefined> {
  try {
    return await readFile(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

export async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** Writes a file, but never replaces different existing content unless asked to. */
export async function writeWithoutClobber(
  path: string,
  content: string | Uint8Array,
  overwrite = false
): Promise<void> {
  const bytes = typeof content === 'string' ? Buffer.from(content, 'utf-8') : Buffer.from(content);
  const current = await readIfPresent(path);
  if (current?.equals(bytes)) return;
  if (current && !overwrite) {
    throw new Error(`${path} already exists with different content; pass overwrite: true to replace it.`);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
}
