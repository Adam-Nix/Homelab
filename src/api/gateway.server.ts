import { env } from '~/env.server';
import { withinLimit } from './body.server';
import { problemTypes } from './errors';

/**
 * These describe the hop to us, not the hop to the service. The X-Forwarded
 * headers stay: `server/index.ts` has replaced them with values it trusts.
 */
const hopHeaders = [
  'host',
  'connection',
  'keep-alive',
  'content-length',
  'transfer-encoding',
  'accept-encoding',
  'expect',
  'te',
  'trailer',
  'upgrade',
];

const patience = 15_000;

function unavailable() {
  const problem = { type: problemTypes.unavailable, title: 'The service did not answer', status: 503 };
  return Response.json(problem, { status: 503, headers: { 'Content-Type': 'application/problem+json' } });
}

function tooLarge() {
  const problem = { type: 'about:blank', title: 'That is too much to send at once', status: 413 };
  const headers = { 'Content-Type': 'application/problem+json', Connection: 'close' };
  return Response.json(problem, { status: 413, headers });
}

/**
 * Answers one `/v1` request, from the mock service or by passing it to the
 * real one. Everything the app asks for goes through here, so switching
 * services is a matter of configuration.
 */
export async function answer(incoming: Request): Promise<Response> {
  const request = await withinLimit(incoming);
  if (!request) return tooLarge();
  if (env.mode === 'mock') {
    const { answerFromMock } = await import('~/mock/service.server');
    return answerFromMock(request);
  }
  const { pathname, search } = new URL(request.url);
  const headers = new Headers(request.headers);
  for (const name of hopHeaders) headers.delete(name);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let response: Response;
  try {
    response = await fetch(`${env.apiOrigin}${pathname}${search}`, {
      method: request.method,
      headers,
      redirect: 'manual',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(patience)]),
      ...(hasBody ? { body: await request.arrayBuffer() } : {}),
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    return unavailable();
  }
  const responseHeaders = new Headers(response.headers);
  // fetch has already unpacked the body.
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}
