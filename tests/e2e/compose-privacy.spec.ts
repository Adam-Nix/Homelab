import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/** Every one of these is in the pasted file, and none may leave the field. */
const markers = [
  'MARKERCOMMENT',
  'MARKERSECRET',
  'MARKERVOLUME',
  'MARKERHOST',
  'MARKERLABEL',
  'MARKERPORT',
  'MARKERREGISTRY',
  'MARKERTAG',
  'MARKERSERVICE',
  // An image name we do not know is shown on screen, and still goes nowhere.
  'markerimage',
];

const compose = `
# MARKERCOMMENT
services:
  MARKERSERVICE:
    image: MARKERREGISTRY.example.com/jellyfin/jellyfin:MARKERTAG
    hostname: MARKERHOST.lan
    environment:
      - DB_PASSWORD=MARKERSECRET
    volumes: ['/srv/MARKERVOLUME:/data']
    ports: ['8096:8096', 'MARKERPORT']
    labels: { traefik.rule: MARKERLABEL }
  other:
    image: someone/markerimage:1
`;

/** A new account, so its rack is empty and everything found can be ticked. */
async function signUp(context: BrowserContext, origin: string) {
  const handle = `importer-${Date.now() % 1_000_000}`;
  const email = `${handle}@example.test`;
  const headers = { origin };
  await context.request.post('/v1/auth/email-links', {
    data: { email, signUp: { handle, displayName: 'Importer' } },
    headers,
  });
  const outbox = await context.request.get(`/v1/mock/outbox?email=${email}`);
  const { link } = (await outbox.json()) as { link: string };
  const token = new URL(link, origin).searchParams.get('token');
  await context.request.post('/v1/auth/email-links/use', { data: { token }, headers });
}

/** Everything the page has kept anywhere it could keep something. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const kept: unknown[] = [
      JSON.stringify(localStorage),
      JSON.stringify(sessionStorage),
      document.cookie,
      location.href,
    ];
    kept.push(history.state);
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        kept.push(request.url, await (await cache.match(request))?.text());
      }
    }
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue;
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(new Error('could not open'));
      });
      for (const store of database.objectStoreNames) {
        const all = database.transaction(store).objectStore(store).getAll();
        kept.push(await new Promise((resolve) => (all.onsuccess = () => resolve(all.result))));
      }
      database.close();
    }
    return JSON.stringify(kept);
  });

test('a pasted compose file stays on the device', async ({ page, context, baseURL }) => {
  await signUp(context, baseURL ?? '');
  const sent: string[] = [];
  const logged: string[] = [];
  context.on('request', (request) => {
    sent.push(request.url(), JSON.stringify(request.headers()), request.postData() ?? '');
  });
  page.on('console', (message) => logged.push(message.text()));

  await page.goto('/my-rack/import', { waitUntil: 'networkidle' });
  const field = page.getByRole('textbox', { name: 'Your Compose file' });
  await field.fill(compose);
  await page.getByRole('button', { name: 'Find my apps' }).click();

  await expect(page.getByRole('checkbox', { name: /Jellyfin/ })).not.toBeChecked();
  await expect(page.getByText('someone/markerimage')).toBeVisible();
  // Go through to the end, so that whatever confirming sends is checked too.
  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(field).toHaveValue('');
  await field.fill(compose);
  await page.getByRole('button', { name: 'Find my apps' }).click();
  await page.getByRole('button', { name: 'Tick all' }).click();
  await page.getByRole('button', { name: 'Add 1 app' }).click();
  await expect(page).toHaveURL(/\/my-rack$/);
  await page.waitForLoadState('networkidle');

  const everything = [sent.join('\n'), await stored(page), JSON.stringify(await context.cookies())];
  for (const marker of markers) {
    for (const [index, where] of [...everything, logged.join('\n')].entries()) {
      expect(where.toLowerCase(), `${marker} in place ${index}`).not.toContain(marker.toLowerCase());
    }
  }
  expect(sent.length).toBeGreaterThan(0);
});
