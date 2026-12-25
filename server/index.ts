import path from 'node:path';
import { createRequestHandler } from '@react-router/express';
import compression from 'compression';
import express from 'express';
import type { ServerBuild } from 'react-router';
import { packedFiles } from './packed-files.ts';
import { refuseMethods } from './refused-methods.ts';

const port = Number(process.env.PORT ?? 3000);
const client = path.resolve(import.meta.dirname, '../build/client');
const buildPath = '../build/server/index.js';
const build = (await import(buildPath)) as ServerBuild;

const app = express();
app.disable('x-powered-by');
// Whatever NODE_ENV says: otherwise Express shows visitors its stack traces.
app.set('env', 'production');
// One reverse proxy in front is the usual home set-up. It decides the public address and scheme.
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);

/**
 * Anyone can send X-Forwarded headers. These are replaced with what Express
 * worked out under the trust setting above, so what reads them later can rely on them.
 */
app.use((request, _, next) => {
  const { ip, protocol, host } = request;
  delete request.headers.forwarded;
  request.headers['x-forwarded-for'] = ip;
  request.headers['x-forwarded-proto'] = protocol;
  request.headers['x-forwarded-host'] = host;
  next();
});

app.use((_, response, next) => {
  response.set({
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-create=(self), publickey-credentials-get=(self)',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
  });
  next();
});
app.use(refuseMethods);
// The same figure as `bodyLimit` in the app, which also counts bodies that declare no length.
app.use((request, response, next) => {
  if (Number(request.headers['content-length']) <= 1_000_000 || !request.headers['content-length']) {
    next();
    return;
  }
  response.status(413).set('Connection', 'close').type('text').send('That is too much to send at once.');
});

app.get('/healthz', (_, response) => {
  response.type('text').send('ok');
});

app.use(packedFiles(client));
// File names under /assets change with their contents, so they never go stale.
app.use('/assets', express.static(path.join(client, 'assets'), { immutable: true, maxAge: '1y' }));
app.use(
  express.static(client, {
    index: false,
    maxAge: '1h',
    setHeaders(response, file) {
      if (file.endsWith('.woff2')) response.setHeader('Cache-Control', 'public, max-age=2592000');
      // A stale worker would hold back every later update.
      if (/\/sw\.js(\.br|\.gz)?$/.test(file.replaceAll('\\', '/')))
        response.setHeader('Cache-Control', 'no-cache');
    },
  }),
);

app.use(compression());
app.use(createRequestHandler({ build, mode: 'production' }));

const failed: express.ErrorRequestHandler = (error, _, response, next) => {
  const { code, status, message } = error as { code?: string; status?: number; message?: string };
  if (response.headersSent) {
    next(error);
    return;
  }
  // A Host header that makes no address is the sender's mistake.
  const answer = code === 'ERR_INVALID_URL' ? 400 : (status ?? 500);
  if (answer >= 500) console.error('Server error:', message);
  response
    .status(answer)
    .type('text')
    .send(answer >= 500 ? 'Something went wrong.' : 'That request could not be read.');
};
app.use(failed);

const server = app.listen(port, () => {
  console.log(`Ready on http://localhost:${port}`);
});

// A request has to arrive within this, so that slow senders cannot hold every connection. Browsers
// also open spare ones and say nothing on them for a while, so it is not shorter.
server.requestTimeout = 60_000;
server.headersTimeout = 60_000;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // Open connections should not hold up a restart for long.
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
