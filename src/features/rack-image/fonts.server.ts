import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * The server code runs from `src` in development and from `build/server` in
 * production, so the fonts are found by looking upwards rather than by a fixed path.
 */
export function fontFiles(from = import.meta.dirname) {
  const names = ['archivo-regular.ttf', 'archivo-label.ttf'];
  for (let folder = from; ; folder = path.dirname(folder)) {
    const files = names.map((name) => path.join(folder, 'server', 'fonts', name));
    if (files.every((file) => existsSync(file))) return files;
    if (folder === path.dirname(folder)) throw new Error('The fonts for homelab pictures are missing.');
  }
}
