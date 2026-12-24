import { existsSync } from 'node:fs';
import path from 'node:path';
import type { RequestHandler } from 'express';

const types: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

/** Points a request at the `.br` or `.gz` made at build time, when the browser can read it. */
export function packedFiles(root: string): RequestHandler {
  const known = new Map<string, boolean>();
  const has = (file: string) => {
    const seen = known.get(file) ?? existsSync(file);
    known.set(file, seen);
    return seen;
  };
  return (request, response, next) => {
    const type = types[path.extname(request.path)];
    const encoding = type && request.acceptsEncodings(['br', 'gzip']);
    if (!type || !encoding) { next(); return; }
    const suffix = encoding === 'br' ? '.br' : '.gz';
    // Only names the build itself produced can match, and none of them contain "..".
    const file = path.join(root, path.normalize(request.path));
    if (!file.startsWith(root) || !has(file + suffix)) { next(); return; }
    request.url = request.path + suffix;
    response.set({ 'Content-Encoding': encoding, 'Content-Type': type, Vary: 'Accept-Encoding' });
    next();
  };
}
