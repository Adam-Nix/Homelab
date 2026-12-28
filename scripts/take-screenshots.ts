/**
 * Takes the pictures in `docs/screenshots`, for looking over the whole site at
 * once. Start the built server with the mock, then:
 * `BASE=http://localhost:3000 node scripts/take-screenshots.ts`
 * `BROWSER=firefox` or `webkit` uses another engine, `OUT` another folder.
 */
import { mkdir } from 'node:fs/promises';
import { type Browser, type BrowserContext, chromium, firefox, webkit } from '@playwright/test';

const base = process.env.BASE ?? 'http://localhost:3000';
const engine = process.env.BROWSER ?? 'chromium';
const out = process.env.OUT ?? `docs/screenshots/${engine}`;
const engines = { chromium, firefox, webkit };
if (!(engine in engines)) throw new Error(`BROWSER must be one of ${Object.keys(engines).join(', ')}`);

const sizes = {
  phone: { width: 390, height: 844 },
  small: { width: 320, height: 568 },
  sideways: { width: 844, height: 390 },
  tablet: { width: 820, height: 1180 },
  laptop: { width: 1366, height: 768 },
  wide: { width: 3440, height: 1440 },
};

interface Shot {
  name: string;
  path: string;
  size: keyof typeof sizes;
  as?: 'ada' | 'mara' | 'rowan';
  dark?: true;
  /** The name of a button to press first. */
  press?: string | RegExp;
}

const shots: Shot[] = [
  { name: 'home', path: '/', size: 'phone' },
  { name: 'home', path: '/', size: 'laptop' },
  { name: 'home', path: '/', size: 'wide' },
  { name: 'rack', path: '/@ada', size: 'phone' },
  { name: 'rack', path: '/@ada', size: 'small' },
  { name: 'rack', path: '/@ada', size: 'sideways' },
  { name: 'rack', path: '/@ada', size: 'tablet' },
  { name: 'rack', path: '/@ada?app=immich', size: 'laptop' },
  { name: 'rack', path: '/@ada', size: 'wide' },
  { name: 'rack-dark', path: '/@ada?app=immich', size: 'phone', dark: true },
  { name: 'rack-dark', path: '/@ada?app=immich', size: 'laptop', dark: true },
  { name: 'explore', path: '/explore', size: 'phone' },
  { name: 'explore', path: '/explore', size: 'laptop' },
  { name: 'app', path: '/apps/jellyfin', size: 'phone' },
  { name: 'app', path: '/apps/jellyfin', size: 'laptop' },
  { name: 'compare', path: '/compare/ada/mara', size: 'phone' },
  { name: 'compare', path: '/compare/ada/mara', size: 'laptop', dark: true },
  { name: 'my-rack', path: '/my-homelab', size: 'phone', as: 'ada' },
  { name: 'my-rack', path: '/my-homelab', size: 'laptop', as: 'ada', press: /^Immich/ },
  { name: 'my-rack-order', path: '/my-homelab', size: 'phone', as: 'ada', press: 'Change order' },
  { name: 'add', path: '/my-homelab/add', size: 'phone', as: 'ada' },
  { name: 'import', path: '/my-homelab/import', size: 'laptop', as: 'ada' },
  { name: 'want-to-try', path: '/want-to-try', size: 'phone', as: 'mara' },
  { name: 'roundup', path: '/roundup', size: 'phone', as: 'ada' },
  { name: 'roundup', path: '/roundup', size: 'laptop', as: 'ada' },
  { name: 'notifications', path: '/notifications', size: 'phone', as: 'ada' },
  { name: 'settings', path: '/settings', size: 'phone', as: 'ada' },
  { name: 'settings', path: '/settings', size: 'laptop', as: 'ada', dark: true },
  { name: 'moderation', path: '/moderation', size: 'laptop', as: 'rowan' },
  { name: 'sign-in', path: '/sign-in', size: 'phone' },
  { name: 'not-found', path: '/@nobody', size: 'phone' },
];

type Cookies = Parameters<BrowserContext['addCookies']>[0];

async function session(browser: Browser, handle: string): Promise<Cookies> {
  const context = await browser.newContext({ baseURL: base });
  const headers = { origin: new URL(base).origin };
  const email = `${handle}@example.test`;
  await context.request.post('/v1/auth/email-links', { data: { email }, headers });
  const outbox = await context.request.get(`/v1/mock/outbox?email=${email}`);
  const { link } = (await outbox.json()) as { link: string };
  const token = new URL(link, base).searchParams.get('token');
  await context.request.post('/v1/auth/email-links/use', { data: { token }, headers });
  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

await mkdir(out, { recursive: true });
const browser = await engines[engine as keyof typeof engines].launch();
const sessions = {
  ada: await session(browser, 'ada'),
  mara: await session(browser, 'mara'),
  rowan: await session(browser, 'rowan'),
};

async function take({ name, path, size, as, dark, press }: Shot) {
  const context = await browser.newContext({
    baseURL: base,
    viewport: sizes[size],
    // Twice the detail, except where the picture is already very large.
    deviceScaleFactor: size === 'wide' ? 1 : 2,
    colorScheme: dark ? 'dark' : 'light',
    locale: 'en-IE',
    serviceWorkers: 'block',
  });
  if (as) await context.addCookies(sessions[as]);
  const page = await context.newPage();
  await page.goto(path, { waitUntil: 'networkidle' });
  if (press) {
    await page.getByRole('button', { name: press }).first().click();
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: `${out}/${name}-${size}.jpg`, type: 'jpeg', quality: 75 });
  await context.close();
}

for (let next = 0; next < shots.length; next += 3) {
  await Promise.all(shots.slice(next, next + 3).map(take));
}
await browser.close();
console.log(`${shots.length} pictures in ${out}`);
