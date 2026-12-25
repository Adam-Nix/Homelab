import { canSee } from '../access';
import { notFound, invalidField } from '~/rules/problems';
import { notificationsFor } from '../notify';
import type { PersonRecord } from '../records';
import { removeAccount } from '../remove-account';
import { on } from '../router';
import { screen } from '~/rules/screen';
import { endSession } from '../session';
import { store } from '../store';
import { myRackView, personRef } from '../views';
import { followingView } from './following';
import { wantsView } from './wants';

const member = { access: 'member' } as const;

const settingsView = (me: PersonRecord) => ({
  handle: me.handle,
  displayName: me.displayName,
  bio: me.bio,
  email: me.email,
  passkeys: me.passkeyIds.length,
  notifications: { ...me.settings },
});

/**
 * Everyone stays listed, so a block or mute can always be undone. Someone whose
 * rack cannot be opened goes by the handle alone, which the caller already had.
 */
function hiddenView(me: PersonRecord) {
  const listed = (handle: string) => {
    const person = store().people.get(handle);
    if (!person) return [];
    return [canSee(me, person) ? personRef(person) : { handle, displayName: handle, sample: false }];
  };
  return { blocked: me.blocked.flatMap(listed), muted: me.muted.flatMap(listed) };
}

const without = (list: string[], value: string) => list.filter((one) => one !== value);

function someoneElse(me: PersonRecord, handle: string): PersonRecord {
  if (handle === me.handle) throw invalidField('handle', 'This cannot be done to yourself.');
  const other = store().people.get(handle);
  if (!other) throw notFound();
  return other;
}

export const accountRoutes = [
  on('getSettings', member, ({ me }) => settingsView(me)),

  on('editSettings', member, ({ me, body }) => {
    screen(
      [
        ['displayName', body.displayName],
        ['bio', body.bio],
      ],
      body.acceptPrivacyWarning,
    );
    if (body.displayName !== undefined) me.displayName = body.displayName;
    if (body.bio !== undefined) me.bio = body.bio;
    Object.assign(me.settings, body.notifications);
    return settingsView(me);
  }),

  on('getHiddenPeople', member, ({ me }) => hiddenView(me)),

  on('blockPerson', member, ({ me, params }) => {
    const other = someoneElse(me, params.handle);
    if (!me.blocked.includes(other.handle)) me.blocked.push(other.handle);
    me.followsPeople = without(me.followsPeople, other.handle);
    other.followsPeople = without(other.followsPeople, me.handle);
    return hiddenView(me);
  }),

  on('unblockPerson', member, ({ me, params }) => {
    me.blocked = without(me.blocked, params.handle);
    return hiddenView(me);
  }),

  on('mutePerson', member, ({ me, params }) => {
    const other = someoneElse(me, params.handle);
    if (!me.muted.includes(other.handle)) me.muted.push(other.handle);
    return hiddenView(me);
  }),

  on('unmutePerson', member, ({ me, params }) => {
    me.muted = without(me.muted, params.handle);
    return hiddenView(me);
  }),

  on('signOutElsewhere', member, ({ me, viewer }) => {
    const { sessions, passkeys, emailTokens } = store();
    const current = sessions.get(viewer?.sessionId ?? '');
    for (const [id, one] of sessions) if (one.handle === me.handle && one !== current) sessions.delete(id);
    // With no e-mail address, the passkey they joined with is the one sure way back in.
    const kept = [current?.passkeyId, me.email ? null : me.passkeyIds[0]];
    for (const id of me.passkeyIds) if (!kept.includes(id)) passkeys.delete(id);
    me.passkeyIds = me.passkeyIds.filter((id) => kept.includes(id));
    for (const [id, one] of emailTokens) if (one.email === me.email) emailTokens.delete(id);
    return settingsView(me);
  }),

  on('exportAccount', member, ({ me, header }) => {
    header('Cache-Control', 'no-store');
    return {
      exportedAt: new Date().toISOString(),
      settings: settingsView(me),
      rack: myRackView(me),
      wants: wantsView(me),
      following: followingView(me),
      hidden: hiddenView(me),
      notifications: notificationsFor(me),
    };
  }),

  on('deleteAccount', member, ({ me, request, body, header }) => {
    if (body.confirmHandle !== me.handle) {
      throw invalidField('confirmHandle', 'Type your own handle to confirm.');
    }
    header('Set-Cookie', endSession(request));
    removeAccount(me);
    return null;
  }),
];
