import { test as base, expect } from '@playwright/test';
import { problemsIn, watchConsole } from './console';

/** Playwright's `test`, with every page of the context watched for console trouble. */
export const test = base.extend<{ consoleWatch: undefined }>({
  consoleWatch: [
    async ({ context }, use) => {
      const watching: Promise<void>[] = [];
      context.on('page', (page) => watching.push(watchConsole(page)));
      await use(undefined);
      await Promise.all(watching);
      expect(problemsIn(context), 'console errors and warnings').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
export { signIn } from './auth';
export { expectNoAxeViolations, expectNoSidewaysScroll } from './checks';
export { allow, allowStatus, watchConsole } from './console';
export { forceFailure } from './failures';
