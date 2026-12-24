/**
 * Text shared to the app from another one. The worker takes the form itself, so
 * the text never reaches a server, and hands it to the page once.
 *
 * All of it stays in memory, which a browser empties soon after. So that someone
 * can sign in first, a little is also kept on the device for an hour: the image
 * names of a Compose file, or a single line such as an address. Nothing else.
 */
import { registerRoute } from 'workbox-routing';
import { appConfig } from '~/app.config';
import { readAccount } from './account';
import { cacheNames, sharedKey } from './names';

declare const self: ServiceWorkerGlobalScope;

/** Long enough for the page to open. */
const holdFor = 30_000;
/** Long enough to fetch a sign-in link from your e-mail. */
export const keptFor = 60 * 60 * 1000;
const longestLine = 2000;

let held: string | null = null;
let release: (() => void) | undefined;

interface Kept {
  text: string;
  at: number;
  /** Who was signed in when it was shared. Null for nobody. */
  owner: string | null;
}

/** What may be written down. Whole files are not: they are often full of passwords. */
export function lasting(text: string): string | null {
  const line = /^\s*(?:-\s+)?image:\s*(["']?)([^\s"'#]+)\1\s*(?:#.*)?$/gm;
  const images = [...text.matchAll(line)].map((match) => match[2]);
  if (images.length > 0) {
    return `services:\n${images.map((image, at) => `  app${at + 1}:\n    image: ${image}\n`).join('')}`;
  }
  const trimmed = text.trim();
  return trimmed.length <= longestLine && !trimmed.includes('\n') ? trimmed : null;
}

const handle = async () => (await readAccount().catch(() => null))?.handle ?? null;

/** Removes what is held: on signing out, and before something newer. */
export async function dropShared() {
  held = null;
  release?.();
  await caches.delete(cacheNames.shared);
}

async function keepShared(text: string) {
  const short = lasting(text);
  if (short === null) return;
  const kept: Kept = { text: short, at: Date.now(), owner: await handle() };
  await (await caches.open(cacheNames.shared)).put(sharedKey, Response.json(kept));
}

async function readKept(): Promise<Kept | null> {
  const found = await (await caches.open(cacheNames.shared)).match(sharedKey);
  // Only this module writes the entry.
  return found ? ((await found.json()) as Kept) : null;
}

const expired = (kept: Kept) => Date.now() - kept.at > keptFor;

/** Forgets what has waited too long. */
export async function sweepShared() {
  const kept = await readKept();
  if (kept && expired(kept)) await caches.delete(cacheNames.shared);
}

/** Once only. Never to someone other than whoever was signed in when it was shared. */
export async function takeShared(): Promise<string | null> {
  const fresh = held;
  const kept = await readKept().catch(() => null);
  await dropShared().catch(() => undefined);
  if (kept && (expired(kept) || (kept.owner !== null && kept.owner !== (await handle())))) return null;
  return fresh ?? kept?.text ?? null;
}

/** The first of the file, the text and the address that has anything in it. */
export async function sharedText(form: FormData): Promise<string | null> {
  const { maxBytes } = appConfig.compose;
  const file = form.get('file');
  if (file instanceof File && file.size > 0 && file.size <= maxBytes) return file.text();
  for (const name of ['text', 'url', 'title']) {
    const value = form.get(name);
    if (typeof value === 'string' && value && value.length <= maxBytes) return value;
  }
  return null;
}

/** A form on another website can post here too. Sharing sends no referrer. */
const fromElsewhere = (request: Request) =>
  request.referrer !== '' && !request.referrer.startsWith(`${self.location.origin}/`);

export function handleShare() {
  registerRoute(
    ({ url, sameOrigin }) => sameOrigin && url.pathname === '/share-target',
    async ({ event, request }) => {
      if (!fromElsewhere(request)) {
        const text = await sharedText(await request.formData()).catch(() => null);
        await dropShared().catch(() => undefined);
        held = text;
        // Storage that cannot be written must not stop the page opening.
        if (text !== null) await keepShared(text).catch(() => undefined);
        // Keeps the worker alive until the page has asked, or the time is up.
        const taken = new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            held = null;
            resolve();
          }, holdFor);
          release = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        (event as FetchEvent).waitUntil(taken); // Routes are only ever matched for fetch events.
      }
      return Response.redirect(new URL('/share-target', self.location.origin).href, 303);
    },
    'POST',
  );
}
