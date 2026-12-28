/**
 * A rack that a moderator has hidden, as its owner and as everyone else see it. Hiding cannot be
 * undone, so this has a server of its own, and the people here are nobody else's concern.
 */
import { type Page, expect } from '@playwright/test';
import { signIn, signOut, test } from './pwa-server';

const notice = 'A moderator has hidden your homelab. Only you can see it.';

/** A request made as the person signed in on this page. */
const send = (page: Page, path: string, body: unknown) =>
  page.evaluate(
    async ([to, json]) => {
      const { csrfToken } = (await (await fetch('/v1/session')).json()) as { csrfToken: string };
      const reply = await fetch(to, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: json,
      });
      return reply.status;
    },
    [path, JSON.stringify(body)] as const,
  );

test('the owner of a hidden rack is told, and nobody else', async ({ page }) => {
  await page.goto('/help');
  await signIn(page, 'zanele');
  expect(await send(page, '/v1/reports', { handle: 'bo', reason: 'spam' })).toBeLessThan(300);
  await signOut(page);
  await signIn(page, 'rowan');
  const report = await page.evaluate(async () => {
    const queue = (await (await fetch('/v1/moderation/reports')).json()) as {
      items: { id: string; status: string; about: { handle: string } }[];
    };
    return queue.items.find((one) => one.status === 'open' && one.about.handle === 'bo')?.id;
  });
  expect(await send(page, `/v1/moderation/reports/${report ?? ''}/decision`, { action: 'hide-rack' })).toBe(
    200,
  );
  await signOut(page);
  await signIn(page, 'bo');

  // As the page wakes up, the hidden holder that the server sent it in can still be there.
  const seen = page.getByText(notice).filter({ visible: true });
  await page.goto('/my-homelab');
  await expect(seen).toBeVisible();
  await expect(page.getByRole('link', { name: 'source repository' })).toBeVisible();

  await page.goto('/@bo');
  await expect(seen).toBeVisible();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this homelab' });
  await expect(dialog.getByText(notice)).toBeVisible();
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog.getByRole('img')).toHaveCount(0);

  await signOut(page);
  await page.goto('/@bo');
  await expect(page.getByRole('heading', { name: 'There’s no homelab here' })).toBeVisible();
  await expect(page.getByText(notice)).toHaveCount(0);
});
