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
  const found = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    const over = scrollWidth - clientWidth;
    if (over <= 0) return { over, wide: [] };
    // Named so that a failure in a browser that isn't at hand can be understood.
    const wide = [...document.querySelectorAll('body *')]
      .filter((element) => element.getBoundingClientRect().right > clientWidth + 1)
      .map(
        (element) =>
          `${element.tagName} ${Math.round(element.getBoundingClientRect().right)} ${element.textContent.slice(0, 30)}`,
      );
    return { over, wide: wide.slice(-12) };
  });
  expect(found.over, `sideways scroll, ${label}, from ${found.wide.join(' | ')}`).toBeLessThanOrEqual(0);
}
