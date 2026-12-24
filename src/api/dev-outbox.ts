/**
 * The mock keeps the sign-in links it would have e-mailed. This reads one, for
 * the developer panel only: it is not part of the contract.
 */
export async function readMockOutbox(email: string): Promise<string | null> {
  const response = await fetch(`/v1/mock/outbox?email=${encodeURIComponent(email)}`);
  // Only the mock answers here, with `{ link: string | null }`.
  const { link } = (await response.json()) as { link: string | null };
  return link === null ? null : new URL(link, location.origin).searchParams.get('token');
}
