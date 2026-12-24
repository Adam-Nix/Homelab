import AxeBuilder from '@axe-core/playwright';
import { type Page, expect } from '@playwright/test';

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

export async function expectNoAxeViolations(page: Page) {
  // axe's types come from a newer copy of playwright-core than the one the tests run.
  const axe = new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]);
  const { violations } = await axe.withTags(tags).analyze();
  const short = violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    at: nodes.map((node) => node.target.join(' ')),
  }));
  expect(short, `axe at ${page.url()}`).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page, label = page.url()) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over, `sideways scroll, ${label}`).toBeLessThanOrEqual(0);
}
