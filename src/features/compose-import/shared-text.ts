import type { PageMessage } from '~/sw/messages';

const patience = 2000;

/**
 * Text shared to the installed app from another one. The service worker holds it
 * in memory and hands it over once, so a second call gets null. Nothing is stored.
 */
export async function takeSharedText(): Promise<string | null> {
  // The property is missing altogether outside a secure page.
  const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
  if (!worker) return null;
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve) => {
    const done = (text: string | null) => {
      clearTimeout(timer);
      port1.close();
      resolve(text);
    };
    const timer = setTimeout(() => done(null), patience);
    port1.onmessage = ({ data }: MessageEvent<unknown>) => done(typeof data === 'string' ? data : null);
    worker.postMessage({ type: 'take-shared-text' } satisfies PageMessage, [port2]);
  });
}
