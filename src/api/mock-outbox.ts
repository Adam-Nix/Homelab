/**
 * Mock service only, and not part of the contract: reads the sign-in link the
 * sample service would have e-mailed. Call it only while `useSite().mock` is true.
 */
export async function readMockOutbox(email: string): Promise<string | null> {
  const response = await fetch(`/v1/mock/outbox?email=${encodeURIComponent(email)}`);
  const body = (await response.json()) as { link: string | null };
  return body.link;
}
