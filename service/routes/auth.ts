import type { Session } from '~/api/contract/account';
import { appConfig } from '~/app.config';
import { invalidField, signInRequired } from '~/rules/problems';
import { token } from '~/rules/random';
import { safeNext } from '~/rules/safe-next';
import { screen } from '~/rules/screen';
import { createAccount, handleInUse, handleTaken } from '../accounts';
import { type Db, KeepAndThrow, first } from '../db';
import {
  FIFTEEN_MINUTES,
  linkMessage,
  linkRefused,
  lookAtLink,
  makeLink,
  passkeyMessage,
  takeLink,
} from '../email-links';
import { notificationsFor } from '../notify';
import { checkNewPasskey, checkPasskey, newChallenge, publicKeyTypes } from '../passkeys';
import { type Person, personColumns, personRef } from '../people';
import { type Access, type Context, on } from '../router';
import { endSession, startSession } from '../session';
import type { OperationId } from '~/api/contract/endpoints';

async function sessionView(db: Db, person: Person | null, csrfToken: string): Promise<Session> {
  if (!person) return { person: null, role: 'visitor', csrfToken: '', unreadNotifications: 0 };
  const unread = (await notificationsFor(db, person)).filter((one) => !one.read).length;
  return {
    person: personRef(person),
    role: person.moderator ? 'moderator' : 'member',
    csrfToken,
    unreadNotifications: unread,
  };
}

async function signIn(
  { db, request, header }: Context<OperationId, Access>,
  person: Person,
  next: string,
  isNew: boolean,
  passkeyId: string | null = null,
) {
  const { csrf, setCookie } = await startSession(db, request, person.id, passkeyId);
  header('Set-Cookie', setCookie);
  return { session: await sessionView(db, person, csrf), next, isNew };
}

const personWhere = (db: Db, column: 'id' | 'email', value: string) =>
  first<Person>(db, `select ${personColumns} from people p where p.${column} = $1`, [value]);

export const authRoutes = [
  on('getSession', 'visitor', ({ db, me, csrf }) => sessionView(db, me, csrf)),

  on('signOut', 'visitor', async ({ db, request, header }) => {
    header('Set-Cookie', await endSession(db, request));
    return null;
  }),

  on('checkHandle', 'visitor', async ({ db, params, limiter, address }) => {
    limiter.attempt('handleChecks', address);
    return { handle: params.handle, available: !(await handleInUse(db, params.handle)) };
  }),

  on('passkeyRegisterOptions', 'visitor', async ({ db, me, body, limiter, address, site }) => {
    limiter.attempt('signIns', address);
    // A name they already go by was settled when they took it.
    if (body.displayName !== me?.displayName) {
      screen([['displayName', body.displayName]], body.acceptPrivacyWarning);
    }
    // Someone signed in may add a passkey to their own account.
    if (me?.handle !== body.handle && (await handleInUse(db, body.handle))) throw handleTaken();
    const { handle, displayName } = body;
    const { challengeId, challenge } = await newChallenge(db, 'register', { handle, displayName });
    return {
      challengeId,
      publicKey: {
        challenge,
        rp: { name: appConfig.name, id: new URL(site).hostname },
        // New each time: with the same one, a second passkey on a device would replace the first.
        user: { id: token(16), name: handle, displayName },
        pubKeyCredParams: publicKeyTypes,
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        timeout: 300_000,
        attestation: 'none',
      },
    };
  }),

  on('passkeyRegister', 'visitor', async (context) => {
    const { db, me, body, limiter, address, site, now, mailer, after } = context;
    limiter.attempt('signIns', address);
    const { signUp, passkey } = await checkNewPasskey(db, site, body);
    const known = await first(db, 'select 1 from passkeys where id = $1', [passkey.id]);
    if (known) {
      throw new KeepAndThrow(invalidField('credential', 'That passkey cannot be used. Please try another.'));
    }
    const isOwn = me?.handle === signUp.handle;
    if (!isOwn) limiter.attempt('joins', address);
    const person = isOwn
      ? me
      : await createAccount(context, { ...signUp, inviteCode: body.inviteCode }, null);
    await db.rows(
      'insert into passkeys (id, person_id, public_key, counter, transports, created_at) values ($1, $2, $3, $4, $5, $6)',
      [passkey.id, person.id, Buffer.from(passkey.publicKey), passkey.counter, passkey.transports ?? [], now],
    );
    const { email, handle } = person;
    if (isOwn && email) after(() => mailer.send({ to: email, ...passkeyMessage(site, handle) }));
    return signIn(context, person, '/my-homelab', !isOwn, passkey.id);
  }),

  on('passkeySignInOptions', 'visitor', async ({ db, limiter, address, site }) => {
    limiter.attempt('signIns', address);
    const { challengeId, challenge } = await newChallenge(db, 'sign-in', null);
    return {
      challengeId,
      publicKey: {
        challenge,
        rpId: new URL(site).hostname,
        allowCredentials: [],
        userVerification: 'preferred',
        timeout: 300_000,
      },
    };
  }),

  on('passkeySignIn', 'visitor', async (context) => {
    const { db, body, limiter, address, site } = context;
    limiter.attempt('signIns', address);
    const known = await checkPasskey(db, site, body);
    const person = known ? await personWhere(db, 'id', known.personId) : undefined;
    if (!person) throw new KeepAndThrow(signInRequired());
    return signIn(context, person, '/my-homelab', false, known?.passkeyId);
  }),

  on('sendEmailLink', 'visitor', async ({ db, body, status, limiter, address, site, mailer, after }) => {
    const email = body.email.toLowerCase();
    limiter.attempt('linksFromVisitor', address);
    limiter.attempt('linksToAddress', email);
    if (body.signUp) limiter.attempt('signUpLinks', 'everyone');
    if (body.signUp) screen([['displayName', body.signUp.displayName]], body.signUp.acceptPrivacyWarning);
    // Checked first, so that the refusal does not depend on whether the address has an account.
    if (body.signUp && (await handleInUse(db, body.signUp.handle))) throw handleTaken();
    const known = await first<{ handle: string }>(db, 'select handle from people where email = $1', [email]);
    const expiresAt = new Date(Date.now() + FIFTEEN_MINUTES);
    // An address that already has an account is simply signed in, and the reply never says which.
    const signUp = known || !body.signUp ? null : body.signUp;
    const handle = known?.handle ?? signUp?.handle;
    if (handle) {
      const path = await makeLink(db, { email, signUp, next: safeNext(body.next) }, expiresAt);
      after(() => mailer.send({ to: email, ...linkMessage(`${site}${path}`, signUp !== null, handle) }));
    }
    status(202);
    return { expiresAt: expiresAt.toISOString(), mailed: mailer.ready };
  }),

  on('lookAtEmailLink', 'visitor', ({ db, body, limiter, address }) => {
    limiter.attempt('signIns', address);
    return lookAtLink(db, body.token);
  }),

  on('openEmailLink', 'visitor', async (context) => {
    const { db, body, limiter, address } = context;
    limiter.attempt('signIns', address);
    const { email, signUp, next } = await takeLink(db, body.token);
    const person = await personWhere(db, 'email', email);
    if (person) return signIn(context, person, next, false);
    if (!signUp) throw linkRefused();
    limiter.attempt('joins', address);
    return signIn(context, await createAccount(context, signUp, email), next, true);
  }),
];
