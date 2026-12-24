import { type Page, expect, test } from '@playwright/test';

/** A stand-in security key inside the browser, so the real passkey calls run. */
async function addAuthenticator(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

const signedInAs = async (page: Page) => {
  const reply = await page.request.get('/v1/session');
  const { person } = (await reply.json()) as { person: { handle: string } | null };
  return person?.handle ?? null;
};

test('a passkey made at sign-up signs the same person in again', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The virtual authenticator is part of Chromium.');
  await addAuthenticator(page);
  const handle = `pk-${Date.now().toString(36)}`;

  await page.goto('/sign-up');
  await page.getByRole('textbox', { name: 'Display name' }).fill('Passkey Person');
  await page.getByRole('textbox', { name: 'Handle' }).fill(handle);
  await page.getByRole('button', { name: 'Create account with a passkey' }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  expect(await signedInAs(page)).toBe(handle);

  await page.context().clearCookies();
  await page.goto('/sign-in');
  // Autofill may sign in by itself once a passkey exists, so the button is not always needed.
  const button = page.getByRole('button', { name: 'Sign in with a passkey' });
  await button.click({ timeout: 3000 }).catch(() => undefined);
  await expect(page).toHaveURL(/\/my-rack$/);
  expect(await signedInAs(page)).toBe(handle);
});
