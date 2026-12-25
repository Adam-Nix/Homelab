import type { Settings } from '~/api/contract/account';
import { invalidField, notFound } from '~/rules/problems';
import { paginate } from '~/rules/paging';
import { token } from '~/rules/random';
import { screen } from '~/rules/screen';
import { searchText, signOutElsewhere } from '../accounts';
import { type Db, first, one } from '../db';
import { notificationsFor } from '../notify';
import { type Person, finishesUnlocked, personColumns, personRef } from '../people';
import { isPushService } from '../push';
import { roundupFor } from '../roundup';
import { on } from '../router';
import { currentSession, endSession } from '../session';
import { myRackView } from '../views';
import { followingView, hiddenView, wantsView } from './lists';

async function settingsView(db: Db, me: Person): Promise<Settings> {
  const { passkeys } = await one<{ passkeys: number }>(
    db,
    'select count(*)::int as passkeys from passkeys where person_id = $1',
    [me.id],
  );
  return {
    handle: me.handle,
    displayName: me.displayName,
    bio: me.bio,
    email: me.email,
    passkeys,
    notifications: me.notify,
  };
}

/** More phones and browsers than anybody has. */
const MOST_DEVICES = 20;

export const accountRoutes = [
  on('getSettings', 'member', ({ db, me }) => settingsView(db, me)),

  on('editSettings', 'member', async ({ db, me, body }) => {
    const { displayName = me.displayName, bio = me.bio, notifications, acceptPrivacyWarning } = body;
    screen(
      [
        ['displayName', body.displayName],
        ['bio', body.bio],
      ],
      acceptPrivacyWarning,
    );
    // What was left out of the request may arrive here as undefined, and must not undo anything.
    const chosen = (Object.entries(notifications ?? {}) as [string, boolean | undefined][]).filter(
      ([, value]) => value !== undefined,
    );
    const changed: Person = {
      ...me,
      displayName,
      bio,
      notify: { ...me.notify, ...Object.fromEntries(chosen) },
    };
    await db.rows('update people set display_name = $2, bio = $3, search = $4, notify = $5 where id = $1', [
      me.id,
      displayName,
      bio,
      searchText(changed),
      changed.notify,
    ]);
    return settingsView(db, changed);
  }),

  on('signOutElsewhere', 'member', async ({ db, me, request }) => {
    await signOutElsewhere(db, me, await currentSession(db, request));
    return settingsView(db, me);
  }),

  on('exportAccount', 'member', async ({ db, me, header, now }) => {
    header('Cache-Control', 'no-store');
    return {
      exportedAt: now.toISOString(),
      settings: await settingsView(db, me),
      rack: await myRackView(db, me),
      wants: await wantsView(db, me),
      following: await followingView(db, me),
      hidden: await hiddenView(db, me),
      notifications: await notificationsFor(db, me),
    };
  }),

  on('deleteAccount', 'member', async ({ db, me, request, body, header, now }) => {
    if (body.confirmHandle !== me.handle) {
      throw invalidField('confirmHandle', 'Type your own handle to confirm.');
    }
    header('Set-Cookie', await endSession(db, request));
    await db.rows('insert into retired_handles (handle, retired_at) values ($1, $2)', [me.handle, now]);
    if (me.email) await db.rows('delete from email_links where email = $1', [me.email]);
    // Everything else that is theirs hangs from this row.
    await db.rows('delete from people where id = $1', [me.id]);
    return null;
  }),

  on('getInvite', 'member', ({ me }) =>
    Promise.resolve({ code: me.inviteCode, joined: me.invitesUsed, finishesUnlocked: finishesUnlocked(me) }),
  ),

  on('previewInvite', 'visitor', async ({ db, me, params, limiter, address }) => {
    limiter.attempt('handleChecks', address);
    // The sender handed the code out, so it names them even if their rack is not
    // public. Never to someone they have blocked.
    const from = await first<Person>(
      db,
      `select ${personColumns} from people p where p.invite_code = $1
         and not exists (select 1 from hidden_people h
                          where h.person_id = p.id and h.other_id = $2 and h.kind = 'blocked')`,
      [params.code, me?.id ?? null],
    );
    if (!from) throw notFound();
    return { code: params.code, from: personRef(from) };
  }),

  on('getRoundup', 'member', ({ db, me, now }) => roundupFor(db, me, now)),

  on('listNotifications', 'member', async ({ db, me, query }) =>
    paginate(await notificationsFor(db, me), query),
  ),

  on('markNotificationsRead', 'member', async ({ db, me, body }) => {
    await db.rows('update notifications set read = true where person_id = $1 and at <= $2 and not read', [
      me.id,
      new Date(body.upTo),
    ]);
    return null;
  }),

  on('getPushKey', 'visitor', ({ push }) => Promise.resolve({ publicKey: push.publicKey })),

  on('subscribePush', 'member', async ({ db, me, body, now }) => {
    const { endpoint, keys } = body;
    if (!isPushService(endpoint) || endpoint.length > 1000 || `${keys.p256dh}${keys.auth}`.length > 300) {
      throw invalidField('endpoint', 'That is not a push service we know.');
    }
    // One browser, one row. It belongs to whoever is signed in there now.
    const added = await one<{ id: string }>(
      db,
      `insert into push_subscriptions as s (id, person_id, endpoint, p256dh, auth, added_at)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
         id = case when s.person_id = excluded.person_id then s.id else excluded.id end,
         person_id = excluded.person_id, added_at = excluded.added_at
       returning id`,
      [`push_${token(12)}`, me.id, endpoint, keys.p256dh, keys.auth, now],
    );
    // A message goes to each of them, so the ones added longest ago make room.
    await db.rows(
      `delete from push_subscriptions where person_id = $1 and id not in (
         select id from push_subscriptions where person_id = $1 order by added_at desc, id = $2 desc limit ${MOST_DEVICES})`,
      [me.id, added.id],
    );
    return added;
  }),

  on('unsubscribePush', 'member', async ({ db, me, params }) => {
    const gone = await first(
      db,
      'delete from push_subscriptions where id = $1 and person_id = $2 returning id',
      [params.id, me.id],
    );
    if (!gone) throw notFound();
    return null;
  }),
];
