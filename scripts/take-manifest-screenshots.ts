/**
 * Takes the screenshots that browsers show when offering to install the app.
 * Start the server with the mock, then:
 * `BASE=http://localhost:3000 node scripts/take-manifest-screenshots.ts`
 * `--placeholders` pictures a sample rack everywhere, for before the other screens exist.
 */
import { mkdir } from 'node:fs/promises';
import { type Browser, chromium } from '@playwright/test';

const base = process.env.BASE ?? 'http://localhost:3000';
const person = process.env.PERSON ?? 'mara';
const placeholders = process.argv.includes('--placeholders');
const out = 'public/icons/screenshots';

/** Sizes the manifest declares: a layout size times a pixel ratio. */
const shapes = {
  narrow: { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  wide: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 },
};

const shots = [
  { name: 'narrow-1', shape: 'narrow', path: '/my-rack' },
  { name: 'narrow-2', shape: 'narrow', path: '/explore' },
  { name: 'wide-1', shape: 'wide', path: '/my-rack' },
  { name: 'wide-2', shape: 'wide', path: '/explore' },
] as const;

async function signedIn(browser: Browser, shape: keyof typeof shapes) {
  const context = await browser.newContext({ ...shapes[shape], baseURL: base, colorScheme: 'light' });
  const headers = { origin: new URL(base).origin };
  const email = `${person}@example.test`;
  await context.request.post('/v1/auth/email-links', { data: { email }, headers });
  const outbox = await context.request.get(`/v1/mock/outbox?email=${email}`);
  const { link } = (await outbox.json()) as { link: string };
  const token = new URL(link, base).searchParams.get('token');
  await context.request.post('/v1/auth/email-links/use', { data: { token }, headers });
  return context;
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
// One sign-in at a time: the practice outbox only holds the newest link.
for (const { name, shape, path } of shots) {
  const context = await signedIn(browser, shape);
  const page = await context.newPage();
  await page.goto(placeholders ? `/@${person}` : path, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${out}/${name}.png` });
  await context.close();
  console.log(`${out}/${name}.png`);
}
await browser.close();
