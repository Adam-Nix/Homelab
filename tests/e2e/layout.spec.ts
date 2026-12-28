import type { BrowserContext, Page } from '@playwright/test';
import {
  allow,
  allowStatus,
  expect,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  signIn,
  test,
} from '../support/fixtures';
import type { Handle } from '../support/people';
import { hydrated } from '../support/hydrated';
import { layoutProblems, obscuredWhenTabbedTo } from '../support/layout';

/** Every route here gets every check. Add new screens to this list. */
const publicRoutes = [
  '/',
  '/@ada',
  '/@ada?app=immich',
  '/@bo',
  '/@sanjay',
  '/@priya',
  '/@bellamy',
  '/@nobody',
  '/explore',
  '/explore?q=nothing-is-called-this',
  '/apps/jellyfin',
  '/apps/plex',
  '/compare/ada/mara',
  '/help',
  '/about',
  '/privacy',
  '/accessibility',
  '/terms',
  '/changelog',
  '/sign-in',
  '/sign-up',
  '/offline',
];
/** Opened by someone signed in. */
const ownRoutes = [
  { path: '/want-to-try', as: 'ada' as const },
  { path: '/roundup', as: 'ada' as const },
  { path: '/notifications', as: 'ada' as const },
  { path: '/moderation', as: 'rowan' as const },
  ...['/settings', '/invite', '/welcome'].map((path) => ({ path, as: 'ada' as const })),
  // Only looked at: nothing here is pressed, so nobody's rack changes.
  ...['/my-homelab', '/my-homelab/add', '/my-homelab/import', '/my-homelab/preview'].map((path) => ({
    path,
    as: 'ada' as const,
  })),
];
const routes: { path: string; as?: Handle }[] = [...publicRoutes.map((path) => ({ path })), ...ownRoutes];

const touchSizes = [
  [320, 568],
  [360, 800],
  [390, 844],
  [414, 896],
  [667, 375],
  [844, 390],
  [768, 1024],
  [820, 1180],
] as const;
const pointerSizes = [
  [1280, 800],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
] as const;

/** The sizes used where only the reader's own settings change. */
const adjusted = [
  [320, 568],
  [820, 1180],
  [1366, 768],
] as const;

async function arrive(page: Page, context: BrowserContext, path: string) {
  if (path === '/@nobody') allowStatus(context, 404);
  await page.goto(path);
  await page.waitForLoadState('networkidle');
}

const resize = (page: Page, [width, height]: readonly [number, number]) =>
  page.setViewportSize({ width, height });

/** A stylesheet the content policy allows, unlike an added `<style>` element. */
const applyStyles = (page: Page, css: string) =>
  page.evaluate((text) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    document.adoptedStyleSheets = [sheet];
  }, css);

const textSpacing = `* { line-height: 1.5 !important; letter-spacing: 0.12em !important;
  word-spacing: 0.16em !important; } p { margin-block-end: 2em !important; }`;

for (const { path: route, as } of routes) {
  test.describe(route, () => {
    test.beforeEach(async ({ context }) => {
      if (as) await signIn(context, as);
    });

    for (const theme of ['light', 'dark'] as const) {
      for (const [kind, sizes, hasTouch] of [
        ['touch', touchSizes, true],
        ['pointer', pointerSizes, false],
      ] as const) {
        test.describe(`${theme}, ${kind}`, () => {
          test.use({ colorScheme: theme, hasTouch });

          test('fits every size, with targets large enough and text readable', async ({ page, context }) => {
            test.slow();
            await arrive(page, context, route);
            const problems: string[] = [];
            for (const size of sizes) {
              await resize(page, size);
              problems.push(...(await layoutProblems(page, hasTouch, size.join('×'))));
            }
            expect(problems).toEqual([]);
          });
        });
      }

      test.describe(`${theme}, checks by eye and ear`, () => {
        test.use({ colorScheme: theme });

        test('has no axe violations, on a phone or a desktop', async ({ page, context }) => {
          await arrive(page, context, route);
          for (const size of [
            [390, 844],
            [1366, 768],
          ] as const) {
            await resize(page, size);
            await expectNoAxeViolations(page);
          }
        });
      });
    }

    test('arrives with the styles for all it shows', async ({ browser, context }) => {
      // Without scripts there are only the styles the page itself asks for.
      const plain = await browser.newContext({
        javaScriptEnabled: false,
        storageState: await context.storageState(),
      });
      const page = await plain.newPage();
      await page.goto(route);
      const bare = await page.evaluate(() => {
        const css = [...document.styleSheets]
          .flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText))
          .join('\n');
        const used = [...document.querySelectorAll('[class]')].flatMap((element) => [...element.classList]);
        // Ours start with an underscore. The libraries' own names need no styles.
        return [...new Set(used)].filter((name) => name.startsWith('_') && !css.includes(`.${name}`));
      });
      await plain.close();
      expect(bare).toEqual([]);
    });

    test('nothing focused hides behind the bottom bar', async ({ page, context }) => {
      await arrive(page, context, route);
      for (const size of [
        [320, 568],
        [667, 375],
      ] as const) {
        await resize(page, size);
        await page.reload();
        await page.waitForLoadState('networkidle');
        expect(await obscuredWhenTabbedTo(page), size.join('×')).toEqual([]);
      }
    });

    for (const [name, css] of [
      ['200% text', 'html { font-size: 200% !important; }'],
      ['wider text spacing', textSpacing],
    ] as const) {
      test(`does not scroll sideways with ${name}`, async ({ page, context }) => {
        await arrive(page, context, route);
        await applyStyles(page, css);
        for (const size of adjusted) {
          await resize(page, size);
          await expectNoSidewaysScroll(page, `${name} at ${size.join('×')}`);
        }
      });
    }

    test('holds up with forced colours and less motion', async ({ page, context }) => {
      await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
      await arrive(page, context, route);
      for (const size of adjusted) {
        await resize(page, size);
        await expectNoSidewaysScroll(page, `forced colours at ${size.join('×')}`);
      }
      const moving = await page.evaluate(
        () => document.getAnimations().filter((one) => one.playState === 'running').length,
      );
      expect(moving, 'animations still running').toBe(0);
    });
  });
}

/** One check for each thing the first review of the rack page found about layout. */
test.describe('what the first review found', () => {
  test('the share dialog fits a phone and keeps its close button on screen', async ({ page, context }) => {
    allowStatus(context, 404);
    await resize(page, [320, 568]);
    await arrive(page, context, '/@ada');
    await page.getByRole('button', { name: 'Share', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Share this homelab' });
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('units keep their front panels on a phone', async ({ page, context }) => {
    await resize(page, [360, 800]);
    await arrive(page, context, '/@ada');
    // The panel is decoration with no name, so it is found by the attribute that picks its pattern.
    const panel = page.getByRole('button', { name: /^Jellyfin/ }).locator('[data-face]');
    await expect(panel).toBeVisible();
    expect((await panel.boundingBox())?.width).toBeGreaterThan(20);
  });

  test('app names in the lists do not break in two', async ({ page, context }) => {
    await resize(page, [320, 568]);
    await arrive(page, context, '/@sanjay');
    for (const list of ['Recent changes', 'Stopped using']) {
      const links = page.locator('section').filter({ has: page.getByRole('heading', { name: list }) });
      const broken = await links
        .getByRole('link')
        .evaluateAll((all) =>
          all.filter((link) => link.getClientRects().length > 1 && !link.textContent.includes(' ')),
        );
      expect(broken).toEqual([]);
    }
  });

  test('a 40-character name leaves room for the rest', async ({ page, context }) => {
    await resize(page, [390, 844]);
    await arrive(page, context, '/@bellamy');
    const title = await page.getByRole('heading', { level: 1 }).boundingBox();
    expect(title?.height).toBeLessThan(844 / 4);
  });

  test('a long rack puts the lamp key and links to the lists above it', async ({ page, context }) => {
    await resize(page, [390, 844]);
    await arrive(page, context, '/@sanjay');
    const rack = await page.getByRole('list', { name: /What Sanjay runs/ }).boundingBox();
    for (const before of [
      page.getByText('A lit lamp means'),
      page.getByRole('main').getByRole('link', { name: 'Stopped using' }),
      page.getByRole('main').getByRole('link', { name: 'Recent changes' }),
    ]) {
      expect((await before.boundingBox())?.y).toBeLessThan(rack?.y ?? 0);
    }
  });

  test('text grows on a very wide screen, and the made-up label stays on one line', async ({
    page,
    context,
  }) => {
    await arrive(page, context, '/@ada');
    const size = () => page.getByRole('main').evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    await resize(page, [1920, 1080]);
    const usual = await size();
    await resize(page, [3440, 1440]);
    expect(await size()).toBeGreaterThan(usual);
    await resize(page, [320, 568]);
    const label = page.getByText('Made-up person');
    expect(await label.evaluate((node) => node.getClientRects().length)).toBe(1);
  });

  test('a message never covers the bottom bar', async ({ page, context }) => {
    await resize(page, [320, 568]);
    await signIn(context, 'lena');
    await arrive(page, context, '/@bo');
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page
      .getByRole('button', { name: 'Unmute', exact: true })
      .or(page.getByRole('button', { name: 'Mute', exact: true }))
      .click();
    const message = await page.getByRole('button', { name: 'Close message' }).boundingBox();
    const bar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
    expect((message?.y ?? 0) + (message?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0);
  });
});

test.describe('what the accessibility review found', () => {
  for (const [name, size] of [
    ['phone', [390, 844]],
    ['desktop', [1280, 800]],
  ] as const) {
    test(`forced colours still show the current page on a ${name}`, async ({ page, context }) => {
      // Safari’s screenshots add a style of their own, which our content policy refuses.
      allow(context, /Refused to apply a stylesheet/, /CSP violation: style-src-elem inline/);
      await page.emulateMedia({ forcedColors: 'active' });
      await resize(page, size);
      await signIn(context, 'ada');
      await arrive(page, context, '/explore');
      const nav = page.getByRole('navigation', { name: 'Main' });
      // Computed colours are reported as written, so what is painted is read from a picture.
      const fill = async (label: string) => {
        const picture = await nav.getByRole('link', { name: label }).screenshot();
        return page.evaluate(async (data) => {
          const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
          context?.drawImage(bitmap, 0, 0);
          return context?.getImageData(6, 6, 1, 1).data.join();
        }, picture.toString('base64'));
      };
      expect(await fill('Explore')).not.toBe(await fill('My homelab'));
    });
  }

  for (const size of [
    [667, 375],
    [844, 390],
  ] as const) {
    test(`a phone on its side (${size.join('×')}) has the navigation in view`, async ({ page, context }) => {
      await resize(page, size);
      await signIn(context, 'ada');
      await arrive(page, context, '/@mara');
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link', { name: 'Explore' })).toBeInViewport({ ratio: 1 });
      await page.mouse.wheel(0, 600);
      await expect(nav.getByRole('link', { name: 'Explore' })).toBeInViewport({ ratio: 1 });
    });
  }

  test('with very little height the bar does not cover the page', async ({ page, context }) => {
    await resize(page, [320, 200]);
    await arrive(page, context, '/@mara');
    const nav = page.getByRole('navigation', { name: 'Main' });
    expect(await nav.evaluate((node) => getComputedStyle(node).position)).toBe('static');
  });

  test('the home rack keeps the width to itself on an upright tablet', async ({ page, context }) => {
    await resize(page, [820, 1180]);
    await arrive(page, context, '/');
    const rack = await page.getByRole('list', { name: /practice homelab/ }).boundingBox();
    const add = await page.getByRole('heading', { name: 'Add an app' }).boundingBox();
    expect(add?.y ?? 0).toBeGreaterThan((rack?.y ?? 0) + (rack?.height ?? 0));
  });
});

test.describe('what the review of the whole site found', () => {
  const usual = [
    [390, 844],
    [820, 1180],
    [1366, 768],
    [1920, 1080],
  ] as const;

  test('your own rack keeps its front panels', async ({ page, context }) => {
    await signIn(context, 'ada');
    await arrive(page, context, '/my-homelab');
    const panel = page.getByRole('button', { name: /^Jellyfin/ }).locator('[data-face]');
    for (const size of usual) {
      await resize(page, size);
      await expect(panel, size.join('×')).toBeVisible();
      expect((await panel.boundingBox())?.width, size.join('×')).toBeGreaterThan(20);
    }
  });

  for (const path of ['/@ada', '/my-homelab']) {
    test(`a long word in an app’s name stays whole on ${path}`, async ({ page, context }) => {
      await signIn(context, 'ada');
      await arrive(page, context, path);
      // React would put back text that changed before it had started.
      await hydrated(page, '[data-unit]');
      // Opening and closing one shows that it has finished, and not only begun.
      const live = page.locator('button[aria-expanded]', { hasText: 'Syncthing' }).first();
      const was = (await live.getAttribute('aria-expanded')) ?? 'false';
      await live.click();
      await expect(live).not.toHaveAttribute('aria-expanded', was);
      await live.click();
      await expect(live).toHaveAttribute('aria-expanded', was);
      // Syncthing is new, so its unit has the least room. The words are longer than any of Ada's.
      // Held on to, because its name changes under the test.
      const unit = await page.getByRole('button', { name: /^Syncthing/ }).elementHandle();
      for (const word of ['Audiobookshelf', 'changedetection.io']) {
        for (const size of usual) {
          await resize(page, size);
          const lines = await unit.evaluate((node, text) => {
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            let name = walker.nextNode();
            while (name && !/^(Syncthing|Audiobookshelf|changedetection)/.test(name.textContent ?? '')) {
              name = walker.nextNode();
            }
            if (!name) return 0;
            name.textContent = text;
            const range = document.createRange();
            range.selectNodeContents(name);
            return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
          }, word);
          expect(lines, `${word} at ${size.join('×')}`).toBe(1);
        }
      }
    });
  }
});

/** The box about an open app stays in view beside a long rack, but only as far as the rack goes. */
for (const path of ['/', '/@ada', '/my-homelab']) {
  test(`the open app never slides over what is under it on ${path}`, async ({ page, context }) => {
    if (path === '/my-homelab') await signIn(context, 'ada');
    await arrive(page, context, path);
    await hydrated(page);
    for (const size of [
      [768, 1024],
      [1024, 768],
      [1366, 768],
      [2560, 1080],
    ] as const) {
      await resize(page, size);
      await page.evaluate(() => scrollTo(0, 0));
      const unit = page.locator('button[aria-expanded]', { hasText: 'Jellyfin' }).first();
      if ((await unit.getAttribute('aria-expanded')) !== 'true') await unit.click();
      const box = page.getByRole('heading', { name: 'Jellyfin', exact: true }).first();
      await expect(box).toBeVisible();
      const covered = await box.evaluate(async (heading) => {
        let stuck: Element | null = heading;
        while (stuck && getComputedStyle(stuck).position !== 'sticky') stuck = stuck.parentElement;
        if (!stuck) return ['nothing here stays in view'];
        // Whatever stands beside it, at any level up to the page itself.
        const others: Element[] = [];
        for (let at: Element | null = stuck; at && at.tagName !== 'MAIN'; at = at.parentElement)
          others.push(...[...(at.parentElement?.children ?? [])].filter((one) => one !== at));
        if (others.length === 0) return ['nothing to compare with'];
        const found = new Set<string>();
        for (let top = 0; top < document.documentElement.scrollHeight; top += 60) {
          scrollTo({ top, behavior: 'instant' });
          await new Promise(requestAnimationFrame);
          const over = stuck.getBoundingClientRect();
          for (const other of others) {
            const under = other.getBoundingClientRect();
            const across = Math.min(over.right, under.right) - Math.max(over.left, under.left);
            const down = Math.min(over.bottom, under.bottom) - Math.max(over.top, under.top);
            if (across > 1 && down > 1) found.add(other.textContent.slice(0, 30));
          }
        }
        return [...found];
      });
      expect(covered, size.join('×')).toEqual([]);
    }
  });
}
