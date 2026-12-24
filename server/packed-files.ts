import { readdirSync } from 'node:fs';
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
  // Listed once at start-up: the build does not change underneath a running server.
  const packed = new Set(
    readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(br|gz)$/.test(file)),
  );
  return (request, response, next) => {
    const type = types[path.extname(request.path)];
    // Asked one at a time: browsers name gzip first, but Brotli is smaller.
    const encoding = type && (request.acceptsEncodings('br') || request.acceptsEncodings('gzip'));
    if (!type || !encoding) {
      next();
      return;
    }
    const suffix = encoding === 'br' ? '.br' : '.gz';
    // Only names the build itself produced can match.
    if (!packed.has(path.normalize(request.path.slice(1)) + suffix)) {
      next();
      return;
    }
    request.url = request.path + suffix;
    response.set({ 'Content-Encoding': encoding, 'Content-Type': type, Vary: 'Accept-Encoding' });
    next();
  };
}
