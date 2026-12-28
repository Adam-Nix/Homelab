import type { Session } from '~/api/contract/account';
import { appConfig } from '~/app.config';
import { createAccount, handleInUse, handleTaken } from '../accounts';
import { safeNext } from '~/rules/safe-next';
import { lookAtToken, sendLink, takeToken } from '../email-links';
import { notificationsFor } from '../notify';
import { checkCredential, newChallenge, rpId } from '../passkeys';
import { invalidField, signInRequired } from '~/rules/problems';
import { token } from '~/rules/random';
import { screen } from '~/rules/screen';
import { MINUTE, attempt } from '../rate-limit';
import type { PersonRecord } from '../records';
import { on } from '../router';
import { endSession, startSession } from '../session';
import { store } from '../store';
import { personRef } from '../views';

const visitor = { access: 'visitor' } as const;

const expired = () => invalidField('token', 'This link has been used or has run out. Ask for a new one.');
const byEmail = (email: string) => [...store().people.values()].find((one) => one.email === email);

/** Passkey and link endpoints share one bucket: the mock cannot tell callers apart. */
const limitSignIns = () => attempt('sign-in', 100, MINUTE);

const sessionView = (person: PersonRecord | null, csrfToken: string): Session => ({
  person: person ? personRef(person) : null,
  role: person ? (person.moderator ? 'moderator' : 'member') : 'visitor',
  csrfToken,
  unreadNotifications: person ? notificationsFor(person).filter((one) => !one.read).length : 0,
});

function signIn(
  request: Request,
  header: (name: string, value: string) => void,
  person: PersonRecord,
  next: string,
  isNew: boolean,
  passkeyId: string | null = null,
) {
  const { csrf, setCookie } = startSession(request, person.handle, passkeyId);
  header('Set-Cookie', setCookie);
  return { session: sessionView(person, csrf), next, isNew };
}

export const authRoutes = [
  on('getSession', visitor, ({ viewer }) => sessionView(viewer?.person ?? null, viewer?.csrf ?? '')),

  on('signOut', visitor, ({ request, header }) => {
    header('Set-Cookie', endSession(request));
    return null;
  }),

  on('checkHandle', visitor, ({ params }) => ({
    handle: params.handle,
    available: !handleInUse(params.handle),
  })),

  on('passkeyRegisterOptions', visitor, ({ request, me, body }) => {
    limitSignIns();
    // A name they already go by was settled when they took it.
    if (body.displayName !== me?.displayName) {
      screen([['displayName', body.displayName]], body.acceptPrivacyWarning);
    }
    // Someone signed in may add a passkey to their own account.
    if (handleInUse(body.handle) && me?.handle !== body.handle) throw handleTaken();
    const { challengeId, challenge } = newChallenge('webauthn.create', body);
    return {
      challengeId,
      publicKey: {
        challenge,
        rp: { name: appConfig.name, id: rpId(request) },
        user: { id: token(16), name: body.handle, displayName: body.displayName },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        timeout: 300_000,
        attestation: 'none',
      },
    };
  }),

  on('passkeyRegister', visitor, ({ request, me, body, header }) => {
    limitSignIns();
    const { credentialId, signUp } = checkCredential(request, 'webauthn.create', body);
    const { passkeys } = store();
    if (!signUp || passkeys.has(credentialId)) {
      throw invalidField('credential', 'That passkey cannot be used. Please try another.');
    }
    const isOwn = me?.handle === signUp.handle;
    const person = isOwn ? me : createAccount({ ...signUp, inviteCode: body.inviteCode }, null);
    person.passkeyIds.push(credentialId);
    passkeys.set(credentialId, person.handle);
    return signIn(request, header, person, '/my-homelab', !isOwn, credentialId);
  }),

  on('passkeySignInOptions', visitor, ({ request }) => {
    limitSignIns();
    const { challengeId, challenge } = newChallenge('webauthn.get', null);
    return {
      challengeId,
      publicKey: {
        challenge,
        rpId: rpId(request),
        allowCredentials: [],
        userVerification: 'preferred',
        timeout: 300_000,
      },
    };
  }),

  on('passkeySignIn', visitor, ({ request, body, header }) => {
    limitSignIns();
    const { credentialId } = checkCredential(request, 'webauthn.get', body);
    const person = store().people.get(store().passkeys.get(credentialId) ?? '');
    if (!person) throw signInRequired();
    return signIn(request, header, person, '/my-homelab', false, credentialId);
  }),

  on('sendEmailLink', visitor, ({ body, status }) => {
    const email = body.email.toLowerCase();
    attempt(`link ${email}`, 10, MINUTE);
    const known = byEmail(email) !== undefined;
    if (body.signUp) screen([['displayName', body.signUp.displayName]], body.signUp.acceptPrivacyWarning);
    // Checked first, so that the refusal does not depend on whether the address has an account.
    if (body.signUp && handleInUse(body.signUp.handle)) throw handleTaken();
    // An address that already has an account is simply signed in, and the reply never says which.
    const signUp = known ? null : (body.signUp ?? null);
    const expiresAt = sendLink(email, known || signUp ? { signUp, next: safeNext(body.next) } : null);
    status(202);
    return { expiresAt: new Date(expiresAt).toISOString(), mailed: true };
  }),

  on('lookAtEmailLink', visitor, ({ body }) => {
    limitSignIns();
    const found = lookAtToken(body.token);
    const person = found && byEmail(found.email);
    const handle = person?.handle ?? found?.signUp?.handle;
    if (!handle) throw expired();
    return { handle, isNew: !person };
  }),

  on('openEmailLink', visitor, ({ request, body, header }) => {
    limitSignIns();
    const found = takeToken(body.token);
    if (!found) throw expired();
    let person = byEmail(found.email);
    const isNew = !person && found.signUp !== null;
    if (!person && found.signUp) person = createAccount(found.signUp, found.email);
    if (!person) throw expired();
    return signIn(request, header, person, found.next, isNew);
  }),
];
