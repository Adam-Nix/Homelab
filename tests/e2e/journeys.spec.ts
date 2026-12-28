/**
 * The main journeys, end to end, by role and visible words, on a desk and on a
 * phone. Each run makes its own accounts, so that sizes and repeats never share
 * anyone who is changed. See `tests/support/people.ts`.
 */
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import type { BrowserContextOptions, Browser, Locator, Page } from '@playwright/test';
import { baseURL } from '../support/base-url';
import { allow, expect, expectNoAxeViolations, signIn, test, watchConsole } from '../support/fixtures';
import { problemsIn } from '../support/console';
import { openSentLink } from '../support/sent-link';
import { savedPaths, setOffline } from './pwa-server';

const sizes = {
  desktop: { viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false },
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
} satisfies Record<string, BrowserContextOptions>;

interface Person {
  handle: string;
  name: string;
  email: string;
}

function someone(journey: number): Person {
  const tail = randomBytes(4).toString('hex');
  const handle = `j${journey}-${tail}`;
  return { handle, name: `Journey ${tail}`, email: `${handle}@example.test` };
}

/**
 * Waits until nothing is still fading: two readings of the controls' colours a
 * frame apart are the same, and no transition is running.
 */
const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const read = () =>
          [...document.querySelectorAll('a, button, button span')]
            .map((node) => {
              const { color, backgroundColor, opacity } = getComputedStyle(node);
              return `${color} ${backgroundColor} ${opacity}`;
            })
            .join();
        const first = read();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const fading = document
              .getAnimations()
              .some((one) => one instanceof CSSTransition && one.playState === 'running');
            resolve(!fading && read() === first);
          }),
        );
      }),
  );

/** A finding fails the test without ending it, so that the rest of the journey is still walked. */
async function axe(page: Page) {
  // A browser may light up whatever a redraw leaves under the pointer a moment later.
  await page.mouse.move(0, 0);
  await settled(page);
  await expectNoAxeViolations(page).catch((error: unknown) => {
    expect.soft(String(error), 'axe').toBe('');
  });
}

const heading = (page: Page, name: string | RegExp, level = 1) =>
  page.getByRole('heading', { level, name, exact: typeof name === 'string' });

/** A unit is named "Jellyfin, media, 1 of 3"; Chromium puts a space before the comma. */
const unit = (page: Page, app: string) =>
  page
    .getByRole('list', { name: /( runs|homelab), \d+ apps?$/ })
    .getByRole('button', { name: new RegExp(`^${app} ?, `) });

async function open(page: Page, address: string) {
  await page.goto(address);
  // A press before the page has woken up would be lost.
  await page.waitForLoadState('networkidle');
}

async function fillSignUp(page: Page, person: Person) {
  await expect(heading(page, 'Make your homelab')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Display name' }).fill(person.name);
  await page.getByRole('textbox', { name: 'Handle' }).fill(person.handle);
  await page.getByRole('textbox', { name: 'Email address' }).fill(person.email);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await openSentLink(page, person.email);
  await page.getByRole('button', { name: 'Finish signing in' }).click();
  await expect(heading(page, 'Set up your homelab')).toBeVisible();
}

async function newAccount(page: Page, journey: number) {
  const person = someone(journey);
  await open(page, '/sign-up');
  await fillSignUp(page, person);
  return person;
}

async function signInByEmail(page: Page, email: string) {
  await open(page, '/sign-in');
  await page.getByRole('textbox', { name: 'Email address' }).fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await openSentLink(page, email);
  await page.getByRole('button', { name: 'Finish signing in' }).click();
  await expect(page).not.toHaveURL(/\/auth\//);
}

/**
 * Picks by keyboard once the list has narrowed to what was typed. A click can
 * land on a list that is being redrawn.
 */
async function pickFirst(page: Page, app: string) {
  await expect(page.getByRole('option').first()).toHaveAccessibleName(new RegExp(`^${app}`));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Add to homelab' })).toBeFocused();
}

/** Adds catalogue apps the way the "Add an app" page does. The first named ends lowest. */
async function addApps(page: Page, ...apps: string[]) {
  await open(page, '/my-homelab/add');
  for (const app of apps) {
    await page.getByRole('combobox', { name: 'Find an app' }).fill(app);
    await pickFirst(page, app);
    await page.getByRole('button', { name: 'Add to homelab' }).click();
    await expect(page.getByText(`${app} is at the top of your homelab.`)).toBeVisible();
  }
}

/** A second person, or the same one on another device. */
async function elsewhere(browser: Browser, size: BrowserContextOptions, at = baseURL) {
  const context = await browser.newContext({ ...size, baseURL: at });
  const page = await context.newPage();
  await watchConsole(page);
  return {
    context,
    page,
    async close() {
      expect(problemsIn(context), 'console errors and warnings, second context').toEqual([]);
      await context.close();
    },
  };
}

/** Read from the text itself: engines differ in where `innerText` breaks a line. */
const rackNames = async (page: Page, label: RegExp) => {
  const list = page.getByRole('list', { name: label });
  await expect(list).toBeVisible();
  const names = await list.getByRole('button', { name: / of \d+/ }).allTextContents();
  return names.map((text) => text.split(',')[0]?.trim() ?? '');
};

/** Taking out is offered on the opened unit. */
async function takeOut(page: Page, app: string) {
  await unit(page, app).click();
  await page.getByRole('button', { name: `Take ${app} out`, exact: true }).click();
  await expect(heading(page, `Why did you stop using ${app}?`, 2)).toBeVisible();
}

const stoppedPanel = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: 'Stopped using', exact: true }) });

/** A way to lose the connection to this server while keeping what it holds. */
async function link() {
  let up = true;
  const proxy = createServer((incoming, outgoing) => {
    if (!up) return void incoming.socket.destroy();
    // The real service only takes changes from the site's own address, and this is another.
    if (process.env.E2E_DATABASE_URL && incoming.headers.origin) incoming.headers.origin = baseURL;
    const upstream = request(
      new URL(incoming.url ?? '/', baseURL),
      { method: incoming.method, headers: incoming.headers },
      (reply) => {
        outgoing.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(outgoing);
      },
    );
    upstream.on('error', () => outgoing.destroy());
    incoming.pipe(upstream);
  });
  await new Promise<void>((resolve) => proxy.listen(0, resolve));
  const address = proxy.address();
  return {
    url: `http://localhost:${typeof address === 'object' && address ? address.port : 0}`,
    cut() {
      up = false;
      proxy.closeAllConnections();
    },
    mend: () => void (up = true),
    close() {
      proxy.closeAllConnections();
      proxy.close();
    },
  };
}

async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  // Tab passes over a button that is not ready, and not every browser comes round again.
  await expect(target).toBeEnabled();
  // Firefox leaves the page after its last control, so what comes earlier is reached backwards.
  const earlier = await target.evaluate(
    (node) =>
      document.activeElement !== null &&
      document.activeElement !== document.body &&
      Boolean(node.compareDocumentPosition(document.activeElement) & Node.DOCUMENT_POSITION_FOLLOWING),
  );
  for (let presses = 0; presses < 120; presses += 1) {
    if (await target.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press(earlier ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`Tab never reached ${target.toString()}`);
}

async function press(page: Page, target: Locator, key = 'Enter') {
  await tabTo(page, target);
  await page.keyboard.press(key);
}

for (const [sizeName, size] of Object.entries(sizes)) {
  test.describe(sizeName, () => {
    test.use(size);
    // Long walks, and CI has two slow workers.
    test.describe.configure({ timeout: 120_000 });

    test('1: a visitor keeps the practice rack by signing up', async ({ page }) => {
      const person = someone(1);
      await open(page, '/');
      await expect(page.getByText('This homelab is yours to change. No account needed.')).toBeVisible();
      await page.getByRole('button', { name: 'Uptime Kuma', exact: true }).click();
      await page.getByRole('button', { name: 'Immich', exact: true }).click();
      await unit(page, 'Immich').click();
      await page
        .getByRole('textbox', { name: 'Why it’s here (optional)' })
        .fill('The family photos live here');
      await page.getByRole('button', { name: 'Save note' }).click();
      await expect(page.getByText('Note saved on this device.')).toBeVisible();
      await page.getByRole('button', { name: 'Close', exact: true }).click();
      await page.getByRole('radio', { name: 'Office beige' }).check();
      const picked = await rackNames(page, /^Your practice homelab/);
      expect(picked).toHaveLength(5);
      await axe(page);

      await page.getByRole('link', { name: 'Keep this homelab' }).click();
      await expect(heading(page, 'Make your homelab')).toBeVisible();
      await axe(page);
      await fillSignUp(page, person);
      await expect(page.getByText('We added the 5 apps you picked before signing up.')).toBeVisible();
      await axe(page);
      await page.getByRole('button', { name: 'Carry on' }).click();
      await expect(heading(page, 'Your hardware', 2)).toBeVisible();
      await axe(page);
      await page.getByRole('button', { name: 'Skip this step' }).click();
      await expect(heading(page, 'Who can see it', 2)).toBeVisible();
      await axe(page);
      await page.getByRole('button', { name: 'Save and carry on' }).click();
      await expect(heading(page, 'Your homelab', 2)).toBeVisible();
      await axe(page);
      await page.getByRole('link', { name: 'Go to your homelab' }).click();

      await expect(heading(page, person.name)).toBeVisible();
      expect(await rackNames(page, / runs, \d+ apps?$/)).toEqual(picked);
      await unit(page, 'Immich').click();
      await expect(page.getByText('The family photos live here')).toBeVisible();
      await axe(page);

      await open(page, '/my-homelab');
      expect(await rackNames(page, / runs, \d+ apps?$/)).toEqual(picked);
      await expect(page.getByRole('radio', { name: 'Office beige' })).toBeChecked();
      expect(await page.evaluate(() => localStorage.getItem('draft-rack'))).toBeNull();
      // Going back to the first run must not bring the draft in a second time.
      await open(page, '/welcome');
      await expect(page.getByText('5 apps in your homelab.')).toBeVisible();
    });

    test('2: a compose file becomes a rack that can be shared', async ({ page }) => {
      const person = await newAccount(page, 2);
      await open(page, '/my-homelab');
      await page.getByRole('link', { name: 'Import from Compose' }).first().click();
      await expect(heading(page, 'Import from Docker Compose')).toBeVisible();
      await axe(page);
      await page
        .getByRole('textbox', { name: 'Your Compose file' })
        .fill(
          [
            'services:',
            '  films:',
            '    image: jellyfin/jellyfin:latest',
            '  dns:',
            '    image: pihole/pihole',
            '  watch:',
            '    image: louislam/uptime-kuma:1',
          ].join('\n'),
        );
      await page.getByRole('button', { name: 'Find my apps' }).click();
      await expect(heading(page, 'Found 3 apps. Tick the ones to add.', 2)).toBeVisible();
      const apps = ['Jellyfin', 'Pi-hole', 'Uptime Kuma'];
      for (const app of apps) await expect(page.getByRole('checkbox', { name: app })).toBeVisible();
      const all = page.getByRole('button', { name: 'Tick all', exact: true });
      if (await all.isVisible()) await all.click();
      await axe(page);
      await page.getByRole('button', { name: /^Add (3 apps|ticked apps)$/ }).click();

      await expect(heading(page, 'Your homelab')).toBeVisible();
      await expect(page.getByText('3 apps', { exact: true })).toBeVisible();
      for (const app of apps) await expect(unit(page, app)).toBeVisible();
      await axe(page);

      await page.getByRole('button', { name: 'Share', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Share this homelab' });
      const picture = dialog.getByRole('img', { name: `A drawing of what ${person.name} runs` });
      await expect(picture).toBeVisible();
      await expect
        .poll(() => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
      await expect(dialog.getByRole('textbox', { name: 'Link', exact: true })).toHaveValue(
        `${baseURL}/@${person.handle}`,
      );
      const address = await dialog.getByRole('link', { name: 'Download the picture' }).getAttribute('href');
      const file = await page.request.get(address ?? '');
      expect(file.headers()['content-type']).toBe('image/png');
      await axe(page);
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();

      // The same rack in words, as a reader of the public page gets it.
      await page.getByRole('link', { name: 'See it as others do' }).click();
      await expect(heading(page, 'As others see it')).toBeVisible();
      await open(page, `/@${person.handle}`);
      expect((await rackNames(page, / runs, 3 apps$/)).sort()).toEqual(apps);
      await axe(page);
    });

    test('3: an app saved from someone found in Explore credits them', async ({ page, browser }) => {
      const owner = await elsewhere(browser, size);
      const them = await newAccount(owner.page, 3);
      await addApps(owner.page, 'Jellyfin');

      const me = await newAccount(page, 3);
      await open(page, '/explore');
      await page.getByRole('searchbox', { name: 'Search homelabs and apps' }).fill(them.name);
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      const result = page.getByRole('heading', { level: 3 }).getByRole('link', { name: them.name });
      await expect(result).toBeVisible();
      await axe(page);
      await result.click();
      await expect(heading(page, them.name)).toBeVisible();
      await unit(page, 'Jellyfin').click();
      await page.getByRole('button', { name: 'Want to try' }).click();
      await expect(page.getByText('On your list').first()).toBeVisible();
      await axe(page);

      await open(page, '/want-to-try');
      await expect(page.getByText(`From ${them.name}`)).toBeVisible();
      await axe(page);
      await page.getByRole('button', { name: 'Installed it: Jellyfin' }).click();
      await expect(page.getByText(`${them.name} gets the credit.`)).toBeVisible();
      await page.getByRole('link', { name: 'See your homelab' }).click();
      await expect(unit(page, 'Jellyfin')).toBeVisible();

      await open(owner.page, '/notifications');
      await expect(
        owner.page
          .getByRole('list', { name: 'Notifications, newest first' })
          .getByText(`${me.name} copied Jellyfin from your homelab`),
      ).toBeVisible();
      await axe(owner.page);
      await owner.close();
    });

    test('4: changes made offline survive a reload and are sent later', async ({ browser }) => {
      const network = await link();
      const here = await elsewhere(browser, size, network.url);
      const { page, context } = here;
      // The browser reports every request the lost connection swallows, Firefox in its own words.
      allow(
        context,
        /Failed to load resource/,
        /ERR_(INTERNET_DISCONNECTED|EMPTY_RESPONSE|FAILED)/,
        /A ServiceWorker passed a promise to FetchEvent\.respondWith\(\) that rejected/,
        // Safari names the search that found no connection, twice.
        /^no-response: no-response :: .*\/v1\/apps\?q=/,
        /^\/localhost:\d+\/v1\/apps\?q=\S+$/,
      );

      const person = await newAccount(page, 4);
      await addApps(page, 'Jellyfin', 'Pi-hole');
      await open(page, '/my-homelab');
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (navigator.serviceWorker.controller) return;
        await new Promise((resolve) => {
          navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
        });
      });
      await open(page, '/my-homelab/add');
      // Leaving before the list of apps is kept would mean asking for it without a connection.
      await expect.poll(() => savedPaths(page)).toContain('private-data /v1/apps?limit=60');
      await open(page, '/my-homelab');
      await expect(unit(page, 'Jellyfin')).toBeVisible();
      await expect.poll(() => savedPaths(page)).toContain('private-pages /my-homelab');
      await expect.poll(() => savedPaths(page)).toContain('private-data /v1/me/rack');

      network.cut();
      await setOffline(context, true);

      await page.getByRole('button', { name: 'Change order' }).click();
      await page.getByRole('button', { name: 'Move Jellyfin up', exact: true }).click();
      await expect(page.getByText('Jellyfin, now 1 of 2')).toBeAttached();
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await unit(page, 'Pi-hole').click();
      await page.getByRole('textbox', { name: 'Why I run it' }).fill('Quietens the adverts');
      await page.getByRole('button', { name: 'Save note' }).click();
      await expect(page.getByText('Saved on this device. It will be sent later.').first()).toBeVisible();
      await page.getByRole('button', { name: 'Close', exact: true }).click();

      await page.getByRole('link', { name: 'Add an app' }).first().click();
      // Search needs a connection, and the page says what to do instead.
      await page.getByRole('combobox', { name: 'Find an app' }).fill('Backup script');
      await expect(page.getByText('Search needs a connection.').last()).toBeVisible();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Type it in yourself' }).click();
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Backup script');
      await page.getByRole('button', { name: 'Use this app' }).click();
      await page.getByRole('button', { name: 'Add to homelab' }).click();
      await expect(page.getByText('Backup script is added. It will be sent later.')).toBeVisible();
      await page.getByRole('link', { name: 'Back to your homelab' }).click();
      await expect(page.getByText('3 changes waiting to be sent')).toBeVisible();
      await axe(page);

      await page.reload();
      await expect(heading(page, 'Your homelab')).toBeVisible();
      await expect(page.getByText('3 changes waiting to be sent')).toBeVisible();
      expect(await rackNames(page, / runs, 3 apps$/)).toEqual(['Backup script', 'Jellyfin', 'Pi-hole']);
      await axe(page);

      network.mend();
      await setOffline(context, false);
      await expect(page.getByText(/changes? waiting to be sent|Sending your changes/)).toHaveCount(0, {
        timeout: 20_000,
      });

      const other = await elsewhere(browser, size);
      await signInByEmail(other.page, person.email);
      await open(other.page, '/my-homelab');
      expect(await rackNames(other.page, / runs, 3 apps$/)).toEqual(['Backup script', 'Jellyfin', 'Pi-hole']);
      await unit(other.page, 'Pi-hole').click();
      await expect(other.page.getByRole('textbox', { name: 'Why I run it' })).toHaveValue(
        'Quietens the adverts',
      );
      await axe(other.page);
      await other.close();
      await here.close();
      network.close();
    });

    test('5: taking apps out, with a reason, without one and with Undo', async ({ page }) => {
      await newAccount(page, 5);
      await addApps(page, 'Jellyfin', 'Pi-hole', 'Immich');
      await open(page, '/my-homelab');

      await takeOut(page, 'Jellyfin');
      await axe(page);
      await page.getByRole('combobox', { name: 'Reason', exact: true }).selectOption('Too much upkeep');
      await page.getByRole('textbox', { name: 'Anything to add (optional)' }).fill('Updates every week');
      await page.getByRole('button', { name: 'Save reason' }).click();
      await expect(page.getByText('Reason saved').first()).toBeAttached();

      // The question is left where it is, and they wander off.
      await takeOut(page, 'Pi-hole');
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Explore' }).click();
      await expect(heading(page, 'Explore homelabs')).toBeVisible();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My homelab' }).click();
      await expect(heading(page, 'Your homelab')).toBeVisible();

      await takeOut(page, 'Immich');
      const sent = page.waitForResponse((response) => response.url().endsWith('/restore'));
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(unit(page, 'Immich')).toBeVisible();
      // The rack redraws before the service has answered. A person is slower than that reload.
      await sent;

      await open(page, '/my-homelab');
      await expect(page.getByText('1 app', { exact: true })).toBeVisible();
      await expect(unit(page, 'Immich')).toBeVisible();
      const panel = stoppedPanel(page);
      const rows = panel.getByRole('listitem');
      await expect(rows).toHaveCount(2);
      await expect(rows.filter({ hasText: 'Jellyfin' })).toContainText('Too much upkeep');
      await expect(rows.filter({ hasText: 'Jellyfin' })).toContainText('Updates every week');
      await expect(rows.filter({ hasText: 'Pi-hole' })).toBeVisible();
      await expect(panel.getByText('Immich')).toHaveCount(0);
      await axe(page);
    });

    test('6: the roundup gives figures only when enough racks are behind them', async ({ page, browser }) => {
      // Read only, so a sample person with many neighbours will do.
      const busy = await elsewhere(browser, size);
      await signIn(busy.context, 'priya');
      await open(busy.page, '/roundup');
      await expect(heading(busy.page, 'Weekly roundup')).toBeVisible();
      const figures = busy.page.getByText(/\d+ of \d+ setups like yours/);
      await expect(figures.first()).toBeVisible();
      const bases = await figures.allTextContents();
      expect(bases.length).toBeGreaterThan(0);
      for (const line of bases) {
        expect(Number(/ of (\d+)/.exec(line)?.[1]), line).toBeGreaterThanOrEqual(20);
      }
      for (const panel of ['What they added', 'What they’re leaving']) {
        await expect(heading(busy.page, panel, 2)).toBeVisible();
      }
      await axe(busy.page);
      await busy.close();

      await newAccount(page, 6);
      await addApps(page, 'Jellyfin');
      await open(page, '/roundup');
      await expect(heading(page, 'Not enough to count yet', 2)).toBeVisible();
      await expect(page.getByText(/turns up here once at least 20 homelabs are behind it/)).toBeVisible();
      await expect(page.getByRole('main').getByText(/\d+ of \d+|\d+ ?%/)).toHaveCount(0);
      await axe(page);
    });

    test('7: a private rack looks the same as no rack at all', async ({ page, browser }) => {
      const person = await newAccount(page, 7);
      await addApps(page, 'Jellyfin');

      const guest = await elsewhere(browser, size);
      // The pages that are meant to be missing answer 404.
      allow(guest.context, /status of 404/);
      const nobody = `no-${person.handle}`;
      const found = async () => {
        await open(guest.page, `/explore?q=${encodeURIComponent(person.name)}`);
        return guest.page.getByRole('heading', { level: 3 }).getByRole('link', { name: person.name });
      };
      await expect(await found()).toBeVisible();
      for (const address of [`/og/${person.handle}.png`, `/badge/${person.handle}.svg`]) {
        expect((await guest.page.request.get(address)).status(), address).toBe(200);
      }

      await open(page, '/my-homelab');
      await page.getByRole('radio', { name: /^Private/ }).check();
      await expect(page.getByText('Saved', { exact: true })).toBeVisible();
      await axe(page);

      await expect(await found()).toHaveCount(0);
      await axe(guest.page);

      const seen = async (handle: string) => {
        const response = await guest.page.goto(`/@${handle}`);
        await guest.page.waitForLoadState('networkidle');
        return {
          status: response?.status(),
          title: (await guest.page.title()).replaceAll(handle, 'X'),
          words: (await guest.page.getByRole('main').innerText()).replaceAll(handle, 'X'),
        };
      };
      const hidden = await seen(person.handle);
      await expect(heading(guest.page, 'There’s no homelab here')).toBeVisible();
      await axe(guest.page);
      expect(hidden).toEqual(await seen(nobody));

      for (const at of [(h: string) => `/og/${h}.png`, (h: string) => `/badge/${h}.svg`]) {
        const answer = async (handle: string) => {
          const response = await guest.page.request.get(at(handle));
          return {
            status: response.status(),
            type: response.headers()['content-type'],
            cache: response.headers()['cache-control'],
            body: (await response.body()).toString('base64').replaceAll(handle, 'X'),
          };
        };
        expect(await answer(person.handle), at(person.handle)).toEqual(await answer(nobody));
      }
      await guest.close();
    });

    test('8: the data can be taken away, and then the account deleted', async ({ page }) => {
      const person = await newAccount(page, 8);
      await addApps(page, 'Jellyfin');
      await open(page, '/my-homelab');
      await unit(page, 'Jellyfin').click();
      await page.getByRole('textbox', { name: 'Why I run it' }).fill('Film night');
      await page.getByRole('button', { name: 'Save note' }).click();
      await expect(page.getByText('Note saved.').first()).toBeVisible();

      await open(page, '/settings');
      await expect(heading(page, 'Settings')).toBeVisible();
      await axe(page);
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download my data' }).click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/\.json$/);
      const text = await readFile(await file.path(), 'utf8');
      expect(() => JSON.parse(text) as unknown).not.toThrow();
      for (const part of [person.handle, person.name, person.email, 'Jellyfin', 'Film night']) {
        expect(text).toContain(part);
      }
      await expect(page.getByText(`Downloaded ${file.suggestedFilename()}.`)).toBeVisible();

      await page.getByRole('textbox', { name: `Type ${person.handle} to confirm` }).fill(person.handle);
      await page.getByRole('button', { name: 'Delete my account' }).click();
      await expect(heading(page, 'Your account is deleted')).toBeVisible();
      await axe(page);

      await open(page, '/sign-in');
      await page.getByRole('textbox', { name: 'Email address' }).fill(person.email);
      await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
      // Practice mode can say there is no such account. The real service never does.
      const nothing = process.env.E2E_DATABASE_URL
        ? heading(page, 'Check your email', 2)
        : page.getByText('No account uses that address, so no link was made.');
      await expect(nothing).toBeVisible();
      await axe(page);
      allow(page.context(), /status of 404/);
      await open(page, `/@${person.handle}`);
      await expect(heading(page, 'There’s no homelab here')).toBeVisible();
    });

    test('9: with the keyboard alone, sign in, add, move, take out and undo', async ({ page, browser }) => {
      const setUp = await elsewhere(browser, size);
      const person = await newAccount(setUp.page, 9);
      await addApps(setUp.page, 'Pi-hole');
      await setUp.close();

      await open(page, '/sign-in');
      await axe(page);
      await tabTo(page, page.getByRole('textbox', { name: 'Email address' }));
      await page.keyboard.type(person.email);
      await page.keyboard.press('Enter');
      await openSentLink(page, person.email, (link) => press(page, link));
      await press(page, page.getByRole('button', { name: 'Finish signing in' }));
      await expect(page).not.toHaveURL(/\/auth\//);
      await page.waitForLoadState('networkidle');

      await press(
        page,
        page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My homelab' }),
      );
      await expect(heading(page, 'Your homelab')).toBeVisible();
      await press(page, page.getByRole('link', { name: 'Add an app' }).first());
      await tabTo(page, page.getByRole('combobox', { name: 'Find an app' }));
      await page.keyboard.type('Jellyfin');
      await pickFirst(page, 'Jellyfin');
      await page.keyboard.press('Enter');
      await expect(page.getByText('Jellyfin is at the top of your homelab.')).toBeVisible();
      await axe(page);
      await press(page, page.getByRole('link', { name: 'Back to your homelab' }));
      await expect(unit(page, 'Jellyfin')).toBeVisible();

      await press(page, page.getByRole('button', { name: 'Change order' }));
      await press(page, page.getByRole('button', { name: 'Move Jellyfin down', exact: true }));
      await expect(page.getByText('Jellyfin, now 2 of 2')).toBeAttached();
      expect(await rackNames(page, / runs, 2 apps$/)).toEqual(['Pi-hole', 'Jellyfin']);

      await press(page, unit(page, 'Jellyfin'));
      await press(page, page.getByRole('button', { name: 'Take Jellyfin out', exact: true }));
      await expect(heading(page, 'Why did you stop using Jellyfin?', 2)).toBeFocused();
      await axe(page);
      await press(page, page.getByRole('button', { name: 'Undo', exact: true }));
      await expect(unit(page, 'Jellyfin')).toBeVisible();
      expect(await rackNames(page, / runs, 2 apps$/)).toEqual(['Pi-hole', 'Jellyfin']);
      // Focus must not fall back to the top of the page.
      await expect(page.locator(':focus')).not.toHaveCount(0);
      await axe(page);
    });
  });
}
