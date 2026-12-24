/** The most anything sent to this server may weigh. `server/index.ts` turns away what says it is more. */
export const bodyLimit = 1_000_000;

/**
 * The request with its body read, or null when that is over the limit. It is
 * counted as it arrives, because the length a sender declares need not be there.
 */
export async function withinLimit(request: Request): Promise<Request | null> {
  if (!request.body || Number(request.headers.get('Content-Length')) > bodyLimit) {
    return request.body ? null : request;
  }
  const reader = (request.body as ReadableStream<Uint8Array>).getReader(); // Request bodies are bytes.
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > bodyLimit) {
      // Left unread rather than cancelled: cancelling closes the connection before the answer is sent.
      reader.releaseLock();
      return null;
    }
    chunks.push(value);
  }
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: await new Blob(chunks as BlobPart[]).arrayBuffer(), // Never shared memory here.
    signal: request.signal,
  });
}
