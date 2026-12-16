import { readdirSync, readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { join, relative, sep } from 'node:path';
import { zipArchive } from './zipArchive.ts';

export const WORDPRESS_PLUGIN_PATH = '/downloads/fetchedby-wordpress.zip';

const PLUGIN_DIR = join(import.meta.dirname, 'wordpress', 'fetchedby');

const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? filesUnder(join(dir, d.name)) : [join(dir, d.name)])).sort();

let cached: Buffer | null = null;

export function wordpressPluginZip(): Buffer {
  cached ??= zipArchive(
    filesUnder(PLUGIN_DIR)
      .filter((file) => !file.split(sep).some((part) => part.startsWith('.')))
      .map((file) => ({ name: `fetchedby/${relative(PLUGIN_DIR, file).split(sep).join('/')}`, content: readFileSync(file) }))
  );
  return cached;
}

export function wordpressPluginRoute(res: ServerResponse, pathname: string): boolean {
  if (pathname !== WORDPRESS_PLUGIN_PATH) return false;
  const zip = wordpressPluginZip();
  res.writeHead(200, {
    'content-type': 'application/zip',
    'content-disposition': 'attachment; filename="fetchedby-wordpress.zip"',
    'content-length': String(zip.length),
    'cache-control': 'public, max-age=3600',
  });
  res.end(zip);
  return true;
}
