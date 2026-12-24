import type { BrowserContext, Page } from '@playwright/test';

const allowed = new WeakMap<BrowserContext, RegExp[]>();
const found = new WeakMap<BrowserContext, string[]>();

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
    if (allowed.get(context)?.some((pattern) => pattern.test(text))) return;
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
