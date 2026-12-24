import { type ParseResult, tooBig } from './parse-images';

export type ReadResult = ParseResult | { ok: false; error: 'timeout' };

const start = () => new Worker(new URL('./compose.worker.ts', import.meta.url), { type: 'module' });

/** One worker per file, ended as soon as it has answered or taken too long. */
export function readImages(text: string, patience = 5000, create = start): Promise<ReadResult> {
  if (tooBig(text)) return Promise.resolve({ ok: false, error: 'too-big' });
  return new Promise((resolve) => {
    const worker = create();
    const finish = (result: ReadResult) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'timeout' }), patience);
    worker.onmessage = (event: MessageEvent<ParseResult>) => finish(event.data);
    worker.onerror = (event) => {
      event.preventDefault();
      finish({ ok: false, error: 'unreadable' });
    };
    worker.postMessage(text);
  });
}
