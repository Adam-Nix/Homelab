import { createHash } from 'node:crypto';
import { ApiError } from '~/api/errors';
import { anonymousApi } from '~/api/server-client.server';
import type { Rack } from '~/api/contract/racks';
import { Busy } from './render-queue';

/** Nothing about the reply says whether the rack is private, hidden or was never there. */
const notFound = () => new Response(null, { status: 404 });
const unavailable = () => new Response(null, { status: 503, headers: { 'Retry-After': '30' } });

interface Picture {
  request: Request;
  /** The last part of the address, such as `ada.png`. */
  file: string;
  extension: 'png' | 'svg';
  type: string;
  draw: (rack: Rack) => string;
  encode: (key: string, svg: string) => Promise<Uint8Array>;
}

/** Answers for a picture that anyone may ask for, so only public racks have one. */
export async function publicPicture({ request, file, extension, type, draw, encode }: Picture) {
  const handle = new RegExp(`^([a-z0-9][a-z0-9-]{0,28}[a-z0-9])\\.${extension}$`).exec(file)?.[1];
  if (!handle) return notFound();
  let rack: Rack;
  try {
    // Without cookies, so the answer is what a stranger would get.
    rack = (await anonymousApi(request).getRack({ params: { handle } })).data;
  } catch (error) {
    return error instanceof ApiError && error.status === 404 ? notFound() : unavailable();
  }
  if (rack.visibility !== 'public') return notFound();

  const svg = draw(rack);
  // Built from what is drawn, so any change to the rack or its owner's name changes the tag.
  const tag = createHash('sha256').update(svg).digest('base64url').slice(0, 24);
  const headers = { 'Cache-Control': 'public, max-age=300', ETag: `"${tag}"` };
  if (request.headers.get('If-None-Match')?.includes(`"${tag}"`)) {
    return new Response(null, { status: 304, headers });
  }
  try {
    const body = await encode(`${handle}:${rack.updatedAt}:${tag}`, svg);
    // Copied into a plain buffer, which is what a response body is typed to take.
    return new Response(new Uint8Array(body), { headers: { ...headers, 'Content-Type': type } });
  } catch (error) {
    if (error instanceof Busy) return unavailable();
    throw error;
  }
}
