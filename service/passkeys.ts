import {
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { invalidField } from '~/rules/problems';
import { token } from '~/rules/random';
import type { SignUp } from './accounts';
import { type Db, KeepAndThrow, first } from './db';

const FIVE_MINUTES = 5 * 60_000;

/** ES256 and RS256: what the options offer. */
const algorithms = [-7, -257];

export const publicKeyTypes = algorithms.map((alg) => ({ type: 'public-key', alg }));

type Kind = 'register' | 'sign-in';

export async function newChallenge(db: Db, kind: Kind, signUp: SignUp | null) {
  const challengeId = token(16);
  const challenge = token();
  await db.rows(
    'insert into passkey_challenges (id, kind, challenge, sign_up, expires_at) values ($1, $2, $3, $4, $5)',
    [challengeId, kind, challenge, signUp, new Date(Date.now() + FIVE_MINUTES)],
  );
  return { challengeId, challenge };
}

export const passkeyRefused = () =>
  invalidField('credential', 'That passkey could not be checked. Please try again.');

interface Answer {
  challengeId: string;
  credential: Record<string, unknown>;
}

/** Uses the challenge up, whatever comes of it. Everything thrown after this has to keep that. */
async function takeChallenge(db: Db, kind: Kind, id: string) {
  const issued = await first<{ challenge: string; signUp: SignUp | null; kind: Kind; expiresAt: Date }>(
    db,
    `delete from passkey_challenges where id = $1
     returning challenge, sign_up as "signUp", kind, expires_at as "expiresAt"`,
    [id],
  );
  if (issued?.kind !== kind || issued.expiresAt <= new Date()) throw new KeepAndThrow(passkeyRefused());
  return issued;
}

/** Checks the new passkey's challenge, origin and signature, and returns what to keep of it. */
export async function checkNewPasskey(db: Db, site: string, { challengeId, credential }: Answer) {
  const { challenge, signUp } = await takeChallenge(db, 'register', challengeId);
  const result = await verifyRegistrationResponse({
    // The library reads it field by field and refuses what is not there.
    response: credential as unknown as RegistrationResponseJSON,
    expectedChallenge: challenge,
    expectedOrigin: site,
    expectedRPID: new URL(site).hostname,
    // Asked for as "preferred", so a key without a PIN will do.
    requireUserVerification: false,
    supportedAlgorithmIDs: algorithms,
  }).catch(() => null);
  if (!result?.verified || !signUp) throw new KeepAndThrow(passkeyRefused());
  return { signUp, passkey: result.registrationInfo.credential };
}

/** The passkey that signed this challenge and whose it is, or null when nobody has it. */
export async function checkPasskey(db: Db, site: string, { challengeId, credential }: Answer) {
  const { challenge } = await takeChallenge(db, 'sign-in', challengeId);
  const id = typeof credential.id === 'string' ? credential.id : '';
  const known = await first<{ personId: string; publicKey: Buffer; counter: number }>(
    db,
    `select person_id as "personId", public_key as "publicKey", counter::float8 as counter
       from passkeys where id = $1`,
    [id],
  );
  if (!known) return null;
  const result = await verifyAuthenticationResponse({
    response: credential as unknown as AuthenticationResponseJSON,
    expectedChallenge: challenge,
    expectedOrigin: site,
    expectedRPID: new URL(site).hostname,
    credential: { id, publicKey: new Uint8Array(known.publicKey), counter: known.counter },
    requireUserVerification: false,
  }).catch(() => null);
  if (!result?.verified) throw new KeepAndThrow(passkeyRefused());
  await db.rows('update passkeys set counter = $2 where id = $1', [id, result.authenticationInfo.newCounter]);
  return { personId: known.personId, passkeyId: id };
}
