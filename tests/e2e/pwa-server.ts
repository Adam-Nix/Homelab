/**
 * A server of this test's own, from a copy of the production build. It can be
 * stopped, which is what offline really is, and its files can be changed, which
 * is what an update really is.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { createServer as createProxy, request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type BrowserContext, type Page, test as base, expect } from '@playwright/test';

function freePort() {
  return new Promise<number>((resolve) => {
    const probe = createServer();
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

export interface OwnServer {
  url: string;
  /** The copy's build/client folder. */
  client: string;
  stop: () => Promise<void>;
  start: () => Promise<void>;
}

async function createOwnServer() {
  const root = await mkdtemp(path.join(tmpdir(), 'pwa-'));
  for (const part of ['server', 'build', 'package.json']) {
    await cp(part, path.join(root, part), { recursive: true });
  }
  await symlink(path.resolve('node_modules'), path.join(root, 'node_modules'), 'junction');
  const port = await freePort();
  const url = `http://localhost:${port}`;
  let child: ChildProcess | null = null;

  const server: OwnServer = {
    url,
    client: path.join(root, 'build/client'),
    async start() {
      child = spawn(process.execPath, ['server/index.ts'], {
        cwd: root,
        env: { ...process.env, PORT: String(port), API_MODE: 'mock', MOCK_DELAY: '0' },
        stdio: 'ignore',
      });
      await expect
        .poll(() =>
          fetch(`${url}/healthz`).then(
            (r) => r.status,
            () => 0,
          ),
        )
        .toBe(200);
    },
    async stop() {
      const running = child;
      child = null;
      if (!running) return;
      const gone = new Promise((resolve) => running.once('exit', resolve));
      running.kill('SIGKILL');
      await gone;
    },
  };
  await server.start();
  return { server, remove: () => rm(root, { recursive: true, force: true }) };
}

export const test = base.extend<{ own: OwnServer }>({
  // Playwright requires the braces even when a fixture needs no others.
  // eslint-disable-next-line no-empty-pattern
  own: async ({}, use) => {
    const { server, remove } = await createOwnServer();
    await use(server);
    await server.stop();
    await remove();
  },
  baseURL: async ({ own }, use) => use(own.url),
});

/**
 * Tells every page whether there is a connection. Playwright's WebKit stops a
 * page from opening at all when offline, before the service worker is asked, so
 * there the page is only told so. The server has to be out of reach as well.
 */
export async function setOffline(context: BrowserContext, offline: boolean) {
  if (context.browser()?.browserType().name() !== 'webkit') {
    await context.setOffline(offline);
    return;
  }
  const tell = (next: boolean) => {
    if (next) sessionStorage.setItem('told-offline', 'yes');
    else sessionStorage.removeItem('told-offline');
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => sessionStorage.getItem('told-offline') === null,
    });
    window.dispatchEvent(new Event(next ? 'offline' : 'online'));
  };
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => sessionStorage.getItem('told-offline') === null,
    });
  });
  for (const page of context.pages()) await page.evaluate(tell, offline);
}

export async function goOffline(context: BrowserContext, own: OwnServer) {
  await own.stop();
  await setOffline(context, true);
}

/** Opens a page and waits for the worker to take charge of it. */
export async function openControlled(page: Page, address: string) {
  await page.goto(address);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
    });
  });
}

/** Signs in from inside the page, as the app does, so that the worker sees it. */
export async function signIn(page: Page, person: string) {
  await page.evaluate(async (email) => {
    const read = async (input: string) => (await (await fetch(input)).json()) as unknown;
    const session = (await read('/v1/session')) as { csrfToken: string };
    const post = (path: string, body: unknown) =>
      fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify(body),
      });
    await post('/v1/auth/email-links', { email });
    const { link } = (await read(`/v1/mock/outbox?email=${email}`)) as { link: string };
    const token = new URL(link, location.origin).searchParams.get('token');
    const used = await post('/v1/auth/email-links/use', { token });
    if (!used.ok) throw new Error(`Sign-in failed with ${used.status}`);
  }, `${person}@example.test`);
}

export async function signOut(page: Page) {
  await page.evaluate(async () => {
    const { csrfToken } = (await (await fetch('/v1/session')).json()) as { csrfToken: string };
    await fetch('/v1/session', { method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken } });
  });
}

/** Every saved answer and page, as `cache address`, with its text. */
export function savedEntries(page: Page) {
  return page.evaluate(async () => {
    const entries: { cache: string; path: string; body: string }[] = [];
    for (const name of await caches.keys()) {
      if (name.includes('precache') || name === 'previous-assets') continue;
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const { pathname, search } = new URL(request.url);
        const body = (await (await cache.match(request))?.text()) ?? '';
        entries.push({ cache: name, path: pathname + search, body });
      }
    }
    return entries;
  });
}

export const savedPaths = async (page: Page) =>
  (await savedEntries(page)).map(({ cache, path: address }) => `${cache} ${address}`);

/**
 * Stands in front of the server and can sit on a reply after the server has
 * made it, which is how an answer comes to arrive after signing out.
 */
export async function holdingProxy(target: string) {
  let held: { path: string; release: () => void; arrived: () => void } | null = null;
  const delays = new Map<string, number>();
  let cut = false;
  const proxy = createProxy((incoming, outgoing) => {
    if (cut) {
      incoming.socket.destroy();
      return;
    }
    const upstream = request(
      new URL(incoming.url ?? '/', target),
      { method: incoming.method, headers: incoming.headers },
      (reply) => {
        const send = () => {
          outgoing.writeHead(reply.statusCode ?? 502, reply.headers);
          reply.pipe(outgoing);
        };
        if (held && incoming.url === held.path) {
          held.release = send;
          held.arrived();
          held = null;
        } else setTimeout(send, delays.get(incoming.url ?? '') ?? 0);
      },
    );
    incoming.pipe(upstream);
  });
  await new Promise<void>((resolve) => proxy.listen(0, resolve));
  const address = proxy.address();
  return {
    url: `http://localhost:${typeof address === 'object' && address ? address.port : 0}`,
    /** Returns once the server has answered `path`; call the result to deliver it. */
    hold(path: string) {
      return new Promise<() => void>((resolve) => {
        const entry = { path, release: () => undefined, arrived: () => resolve(() => entry.release()) };
        held = entry;
      });
    },
    /** Drops every request, or stops doing so. The server behind keeps what it knows. */
    cut: (on: boolean) => {
      cut = on;
      if (on) proxy.closeAllConnections();
    },
    /** Every later reply for `path` is this late. */
    slow: (path: string, ms: number) => delays.set(path, ms),
    close: () => {
      proxy.closeAllConnections();
      proxy.close();
    },
  };
}
