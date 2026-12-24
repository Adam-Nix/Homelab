/**
 * Text shared to the app from another one. The worker takes the form itself, so
 * the text never reaches a server. It is held in memory, handed to the page
 * once and dropped: nothing is written to a cache or a database.
 */
import { registerRoute } from 'workbox-routing';
import { appConfig } from '~/app.config';

declare const self: ServiceWorkerGlobalScope;

/** Long enough for the page to open, and no longer. */
const holdFor = 30_000;

let held: string | null = null;
let release: (() => void) | undefined;

export function takeHeld(): string | null {
  const text = held;
  dropShared();
  return text;
}

/** Forgets what is held: when it is taken, on signing out, and before something newer. */
export function dropShared() {
  held = null;
  release?.();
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
        release?.();
        held = await sharedText(await request.formData()).catch(() => null);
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
