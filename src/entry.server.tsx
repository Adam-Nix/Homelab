import { randomBytes } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { createReadableStreamFromReadable } from '@react-router/node';
import { isbot } from 'isbot';
import { renderToPipeableStream } from 'react-dom/server';
import { type EntryContext, ServerRouter } from 'react-router';
import { setPageSecurity } from '~/app/security-headers.server';

const renderTimeout = 10_000;

/**
 * Pages and their data carry the reader's own session, so no shared cache may keep
 * them. `Vary` also stops the Back button showing one that was made before the
 * cookie changed: a browser reuses a page for history without asking.
 */
function keepPersonal(headers: Headers) {
  headers.set('Cache-Control', 'private, no-cache');
  headers.append('Vary', 'Cookie');
}

export function handleDataRequest(response: Response) {
  keepPersonal(response.headers);
  return response;
}

export default function handleRequest(
  request: Request,
  status: number,
  headers: Headers,
  context: EntryContext,
) {
  const nonce = randomBytes(18).toString('base64');
  const forBot = isbot(request.headers.get('User-Agent'));

  return new Promise<Response>((resolve, reject) => {
    let started = false;
    let finalStatus = status;
    const send = () => {
      started = true;
      const body = new PassThrough();
      headers.set('Content-Type', 'text/html; charset=utf-8');
      keepPersonal(headers);
      setPageSecurity(headers, nonce);
      resolve(new Response(createReadableStreamFromReadable(body), { status: finalStatus, headers }));
      pipe(body);
    };
    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={context} url={request.url} nonce={nonce} />,
      {
        nonce,
        // Everything is ready before rendering starts. By default React still sends large sections
        // as a placeholder plus a script, which would leave readers without scripts with nothing.
        progressiveChunkSize: Infinity,
        ...(forBot ? { onAllReady: send } : { onShellReady: send }),
        onShellError: (error: unknown) => reject(error instanceof Error ? error : new Error('Render failed')),
        onError(error: unknown) {
          finalStatus = 500;
          // The message only: a stack or request could carry someone's details.
          if (started) console.error('Render error:', error instanceof Error ? error.message : 'unknown');
        },
      },
    );
    setTimeout(abort, renderTimeout).unref();
  });
}

/** Refusals such as 404 are normal. Anything else is logged without personal data. */
export function handleError(error: unknown, { request }: { request: Request }) {
  if (request.signal.aborted) return;
  console.error('Unexpected error:', error instanceof Error ? error.stack : 'unknown');
}
