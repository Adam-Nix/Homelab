import type { BrowserContext, Page } from '@playwright/test';

const allowed = new WeakMap<BrowserContext, RegExp[]>();
const found = new WeakMap<BrowserContext, string[]>();

/** What browsers say when nothing is wrong. Which page it lands on is a matter of timing. */
const harmless = [
  // Chromium: the service worker started halfway through a page, so a file was fetched twice.
  /is not used because it is a cross-world service worker resource mismatch/,
  // The same, said another way. Safari says it of the styles React Router fetches ahead of the next page.
  /\/assets\/\S+\.(?:js|css) was preloaded using link preload but not used/,
  // Firefox: the font was a few seconds late on a busy machine.
  /\/fonts\/\S+ preloaded with link preload was not used within a few seconds/,
  // Safari: a page change cut short a request to our own server.
  /^\/localhost:\d+\/\S+ due to access control checks/,
  // Safari: the page or its worker was closed while it copied a reply. WebKit's source says it only then.
  /^Context is stopped$/,
];

/** Lets through messages a test has brought about on purpose. */
export function allow(context: BrowserContext, ...patterns: RegExp[]) {
  allowed.set(context, [...(allowed.get(context) ?? []), ...patterns]);
}

/** Lets through the browser's own message about a status the test asked for. */
export function allowStatus(context: BrowserContext, ...statuses: number[]) {
  allow(
    context,
    ...statuses.map(
      (status) => new RegExp(`Failed to load resource: the server responded with a status of ${status}\\b`),
    ),
  );
}

export function problemsIn(context: BrowserContext) {
  return found.get(context) ?? [];
}

/**
 * Collects console errors and warnings, uncaught errors (hydration ones
 * included) and content policy violations. `test` from `fixtures.ts` watches
 * every page and fails on anything collected.
 */
export async function watchConsole(page: Page) {
  const context = page.context();
  const note = (text: string) => {
    if ([...harmless, ...(allowed.get(context) ?? [])].some((pattern) => pattern.test(text))) return;
    found.set(context, [...problemsIn(context), `${new URL(page.url()).pathname}: ${text}`]);
  };
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') note(message.text());
  });
  page.on('pageerror', (error) => note(error.message));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
}
