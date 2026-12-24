import { env } from '~/env.server';

/**
 * Answers one `/v1` request, from the mock service or by passing it to the
 * real one. Everything the app asks for goes through here, so switching
 * services is a matter of configuration.
 */
export async function answer(request: Request): Promise<Response> {
  if (env.mode === 'mock') {
    const { answerFromMock } = await import('~/mock/service.server');
    return answerFromMock(request);
  }
  const { pathname, search } = new URL(request.url);
  const headers = new Headers(request.headers);
  // These describe the hop to us, not the hop to the service.
  for (const name of ['host', 'connection', 'content-length', 'transfer-encoding', 'accept-encoding']) {
    headers.delete(name);
  }
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const response = await fetch(`${env.apiOrigin}${pathname}${search}`, {
    method: request.method,
    headers,
    redirect: 'manual',
    signal: request.signal,
    ...(hasBody ? { body: await request.arrayBuffer() } : {}),
  });
  const responseHeaders = new Headers(response.headers);
  // fetch has already unpacked the body.
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}
