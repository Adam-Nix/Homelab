import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http';

/** The same figure as the site's own server allows. */
const bodyLimit = 1_000_000;

class TooLarge extends Error {}

/** Counted as it arrives, because the length a sender declares need not be there, or true. */
async function bodyOf(incoming: IncomingMessage): Promise<Buffer> {
  if (Number(incoming.headers['content-length']) > bodyLimit) throw new TooLarge();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of incoming as AsyncIterable<Buffer>) {
    size += chunk.byteLength;
    if (size > bodyLimit) throw new TooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function toRequest(incoming: IncomingMessage): Promise<Request> {
  const { method = 'GET', headers, url = '/' } = incoming;
  const entries = Object.entries(headers).flatMap(([name, value]): [string, string][] =>
    value === undefined ? [] : [[name, Array.isArray(value) ? value.join(', ') : value]],
  );
  const body = await bodyOf(incoming);
  // Joined and not resolved: `//other/path` would otherwise name another host.
  return new Request(`http://service${url}`, {
    method,
    headers: entries,
    ...(body.length > 0 && method !== 'GET' && method !== 'HEAD' ? { body: new Uint8Array(body) } : {}),
  });
}

async function send(outgoing: ServerResponse, response: Response) {
  outgoing.statusCode = response.status;
  for (const [name, value] of response.headers) if (name !== 'set-cookie') outgoing.setHeader(name, value);
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) outgoing.setHeader('Set-Cookie', cookies);
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}

const plain = (outgoing: ServerResponse, status: number, text: string) => {
  outgoing.writeHead(status, { 'Content-Type': 'text/plain' });
  outgoing.end(text);
};

/** Puts `answer` behind a port. `healthy` is asked for `/healthz`. */
export function serve(
  answer: (request: Request) => Promise<Response>,
  healthy: () => Promise<boolean>,
  port: number,
): Server {
  const handle = async (incoming: IncomingMessage, outgoing: ServerResponse) => {
    if (incoming.url === '/healthz') {
      const well = await healthy();
      plain(outgoing, well ? 200 : 503, well ? 'ok' : 'The database does not answer');
      return;
    }
    let request: Request;
    try {
      request = await toRequest(incoming);
    } catch (error) {
      outgoing.setHeader('Connection', 'close');
      if (error instanceof TooLarge) plain(outgoing, 413, 'That is too much to send at once.');
      else plain(outgoing, 400, 'That request could not be read.');
      return;
    }
    await send(outgoing, await answer(request));
  };
  const server = createServer((incoming, outgoing) => {
    handle(incoming, outgoing).catch((error: unknown) => {
      console.error('Could not answer:', error instanceof Error ? error.message : 'unknown');
      outgoing.destroy();
    });
  });
  // A request has to arrive within this, so that slow senders cannot hold every connection.
  server.requestTimeout = 30_000;
  return server.listen(port);
}
