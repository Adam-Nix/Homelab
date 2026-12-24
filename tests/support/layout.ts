import type { Page } from '@playwright/test';

/**
 * Checks one size in a single trip to the page: sideways scroll, text under
 * 13px, and targets. A target under 44px (on touch) or 24px (with a pointer)
 * must still pass WCAG 2.5.8: a 24px circle on it touches no other target.
 */
export function layoutProblems(page: Page, touch: boolean, label: string): Promise<string[]> {
  return page.evaluate(
    ({ touch, label }) => {
      const found: string[] = [];
      const root = document.documentElement;
      const over = root.scrollWidth - root.clientWidth;
      if (over > 0) found.push(`${label}: scrolls sideways by ${over}px`);

      const shown = (node: Element) => {
        const box = node.getBoundingClientRect();
        return box.width > 1 && box.height > 1 && node.checkVisibility({ visibilityProperty: true });
      };
      // Text that only screen readers get is clipped to a pixel.
      const hiddenByDesign = (node: Element) => node.closest('.visuallyHidden') !== null;
      const named = (node: Element) => `"${(node.textContent.trim() || node.tagName).slice(0, 40)}"`;

      for (const node of document.body.querySelectorAll('*')) {
        const ownText = [...node.childNodes].some(
          (child) => child.nodeType === 3 && child.textContent?.trim(),
        );
        if (!ownText || node.closest('svg, script') || !shown(node) || hiddenByDesign(node)) continue;
        const size = parseFloat(getComputedStyle(node).fontSize);
        if (size < 12.99) found.push(`${label}: ${size}px text in ${named(node)}`);
      }

      const targets = [
        ...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea'),
      ]
        // A checkbox or radio is pressed by its whole label.
        .map((node) => ({ node, area: node.closest('label') ?? node }))
        .filter(({ area }) => shown(area) && !area.closest('[popover]:not(:popover-open)'))
        // The skip link waits off screen until focused.
        .filter(({ area }) => area.getBoundingClientRect().bottom + scrollY > 0)
        .map(({ node, area }) => ({ node, box: area.getBoundingClientRect() }));

      const wanted = touch ? 44 : 24;
      for (const { node, box } of targets) {
        if (Math.min(box.width, box.height) >= wanted - 0.5) continue;
        // A link within a sentence is exempt from 2.5.8.
        const sentence = node.parentElement?.textContent.trim() !== node.textContent.trim();
        if (node.tagName === 'A' && getComputedStyle(node).display === 'inline' && sentence) continue;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const tooSmall = Math.min(box.width, box.height) < 23.5;
        const crowded = targets.some((other) => {
          if (other.node === node) return false;
          const dx = Math.max(other.box.left - x, 0, x - other.box.right);
          const dy = Math.max(other.box.top - y, 0, y - other.box.bottom);
          return Math.hypot(dx, dy) < 12;
        });
        if (tooSmall && crowded) {
          found.push(
            `${label}: ${named(node)} is ${Math.round(box.width)}×${Math.round(box.height)} and crowded`,
          );
        }
      }
      return found;
    },
    { touch, label },
  );
}

/** Tabs through the whole page and names whatever the bottom bar covers when focused. */
export async function obscuredWhenTabbedTo(page: Page) {
  const covered: string[] = [];
  for (let presses = 0; presses < 150; presses += 1) {
    await page.keyboard.press('Tab');
    const result = await page.evaluate(() => {
      const focused = document.activeElement;
      if (!focused || focused === document.body) return 'end';
      const bar = [...document.querySelectorAll('nav')].find(
        (nav) => getComputedStyle(nav).position === 'fixed',
      );
      // An open dialog sits above the bar, not under it.
      if (!bar || bar.contains(focused) || focused.closest('dialog')) return null;
      const box = focused.getBoundingClientRect();
      const top = bar.getBoundingClientRect().top;
      return box.bottom > top + 0.5 ? focused.textContent.trim().slice(0, 40) || focused.tagName : null;
    });
    if (result === 'end') break;
    if (result) covered.push(result);
  }
  return covered;
}
