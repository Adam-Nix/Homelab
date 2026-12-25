/**
 * The mock's passkey checks. It confirms the ceremony, challenge and origin in
 * `clientDataJSON` and nothing more: **it does not verify any signature or
 * attestation.** The real service must do both.
 */
import { invalidField } from '~/rules/problems';
import { token } from '~/rules/random';
import { publicOrigin } from './session';
import { store, type Challenge } from './store';

const FIVE_MINUTES = 5 * 60_000;

export const rpId = (request: Request) => new URL(`http://${publicOrigin(request).host}`).hostname;

export function newChallenge(type: Challenge['type'], signUp: Challenge['signUp']) {
  const { challenges } = store();
  const now = Date.now();
  for (const [id, one] of challenges) if (one.expiresAt <= now) challenges.delete(id);
  const challengeId = token(16);
  const challenge = token();
  challenges.set(challengeId, { type, challenge, expiresAt: now + FIVE_MINUTES, signUp });
  return { challengeId, challenge };
}

const refuse = () => invalidField('credential', 'That passkey could not be checked. Please try again.');

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

function clientData(credential: Record<string, unknown>): Record<string, unknown> {
  const encoded = record(credential.response).clientDataJSON;
  if (typeof encoded !== 'string') throw refuse();
  try {
    return record(JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')));
  } catch {
    throw refuse();
  }
}

/** Uses up the challenge and returns the credential id with what the challenge was for. */
export function checkCredential(
  request: Request,
  type: Challenge['type'],
  answer: { challengeId: string; credential: Record<string, unknown> },
) {
  const { challenges } = store();
  const issued = challenges.get(answer.challengeId);
  challenges.delete(answer.challengeId);
  if (issued?.type !== type || issued.expiresAt <= Date.now()) throw refuse();
  const data = clientData(answer.credential);
  const { protocol, host } = publicOrigin(request);
  const origin = request.headers.get('Origin') ?? `${protocol}//${host}`;
  if (data.type !== type || data.challenge !== issued.challenge || data.origin !== origin) throw refuse();
  const id = answer.credential.id;
  if (typeof id !== 'string' || id.length === 0 || id.length > 1024) throw refuse();
  return { credentialId: id, signUp: issued.signUp };
}
