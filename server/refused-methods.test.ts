// @vitest-environment node
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { refuseMethods } from './refused-methods';

const app = express();
app.use(refuseMethods);
app.use((_, response) => void response.send('served'));
const server = createServer(app);

beforeAll(() => new Promise<void>((resolve) => server.listen(0, resolve)));
afterAll(() => void server.close());

const ask = (method: string) =>
  new Promise<{ status?: number | undefined; allow?: string | undefined }>((resolve, reject) => {
    const { port } = server.address() as AddressInfo;
    request({ port, method }, (reply) => {
      reply.resume();
      resolve({ status: reply.statusCode, allow: reply.headers.allow });
    })
      .on('error', reject)
      .end();
  });

it('answers TRACE with 405 and what is allowed', async () => {
  expect(await ask('TRACE')).toEqual({ status: 405, allow: expect.stringContaining('GET') as string });
});

it('lets the others through', async () => {
  expect((await ask('GET')).status).toBe(200);
});
