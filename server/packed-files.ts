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

/** Best first. Browsers name gzip first, but Brotli is smaller. */
const packings = [
  { encoding: 'br', suffix: '.br' },
  { encoding: 'gzip', suffix: '.gz' },
];

/** Points a request at the `.br` or `.gz` made at build time, when the browser can read it. */
export function packedFiles(root: string): RequestHandler {
  // Listed once at start-up: the build does not change underneath a running server.
  const packed = new Set(
    readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(br|gz)$/.test(file)),
  );
  return (request, response, next) => {
    const type = types[path.extname(request.path)];
    const name = path.normalize(request.path.slice(1));
    // Only names the build itself produced can match.
    const found =
      type &&
      packings.find(
        ({ encoding, suffix }) => packed.has(name + suffix) && request.acceptsEncodings(encoding),
      );
    if (!found) {
      next();
      return;
    }
    request.url = request.path + found.suffix;
    response.set({ 'Content-Encoding': found.encoding, 'Content-Type': type, Vary: 'Accept-Encoding' });
    next();
  };
}
