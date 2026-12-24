/** The want-to-try list, open in two tabs at once. */
import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { baseURL } from '../support/base-url';
import { allowStatus, expect, signIn, test } from '../support/fixtures';

/** Puts an app on the list as the page would, without the walk to a rack to do it. */
async function want(api: APIRequestContext, slug: string) {
  const session = (await (await api.get('/v1/session')).json()) as { csrfToken: string };
  const page = (await (await api.get(`/v1/apps/${slug}`)).json()) as { app: { id: string } };
  const reply = await api.post('/v1/me/wants', {
    data: { appId: page.app.id },
    headers: {
      origin: baseURL,
      'X-CSRF-Token': session.csrfToken,
      'Idempotency-Key': randomUUID(),
    },
  });
  expect(reply.ok()).toBe(true);
}

for (const [button, slug, name] of [
  ['Installed it: Frigate', 'frigate', 'Frigate'],
  ['Remove Mealie from your list', 'mealie', 'Mealie'],
] as const) {
  test(`"${button}" says so when another tab has removed it`, async ({ context }) => {
    allowStatus(context, 404);
    await signIn(context, 'farah');
    const here = await context.newPage();
    await want(context.request, slug);
    await here.goto('/want-to-try');
    await here.waitForLoadState('networkidle');
    const there = await context.newPage();
    await there.goto('/want-to-try');
    await there.waitForLoadState('networkidle');
    await there.getByRole('button', { name: `Remove ${name} from your list` }).click();
    await expect(there.getByText(`${name} is off your list`)).toBeVisible();

    await here.getByRole('button', { name: button }).click();
    await expect(here.getByText(`${name} was already removed from your list.`)).toBeVisible();
    await expect(here.getByRole('button', { name: button })).toBeHidden();
  });
}
