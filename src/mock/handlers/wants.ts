import { MOST } from '~/rules/most';
import { notFound, taken, invalidField } from '~/rules/problems';
import { token } from '~/rules/random';
import type { PersonRecord } from '../records';
import { creditable, putOnTop, touch, usableApp } from '../rack-edits';
import { on } from '../router';
import { store } from '../store';
import { appById, myRackView, personRef } from '../views';
import { canSee } from '../access';

const member = { access: 'member' } as const;

export const wantsView = (me: PersonRecord) =>
  me.wants
    .map((want) => {
      const from = want.from ? store().people.get(want.from) : undefined;
      return {
        id: want.id,
        app: appById(want.appId),
        // Named only while their rack is still one you could open.
        from: from && canSee(me, from) ? personRef(from) : null,
        savedAt: want.savedAt,
      };
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

function wantOf(me: PersonRecord, id: string) {
  const want = me.wants.find((one) => one.id === id);
  if (!want) throw notFound();
  return want;
}

export const wantRoutes = [
  on('listWants', member, ({ me }) => ({ items: wantsView(me) })),

  on('addWant', { ...member, again: ({ me }) => ({ items: wantsView(me) }) }, ({ me, body }) => {
    if (!usableApp(me, body.appId)) throw invalidField('appId', 'That app is not one we know.');
    if (me.rack.items.some((item) => item.app.id === body.appId)) {
      throw taken('That app is already in your homelab.');
    }
    if (!me.wants.some((want) => want.appId === body.appId)) {
      if (me.wants.length >= MOST) {
        throw invalidField('appId', `This list holds ${MOST} apps at most.`);
      }
      const from = body.from ? store().people.get(body.from) : undefined;
      me.wants.unshift({
        id: `want_${token(12)}`,
        appId: body.appId,
        from: from && from.handle !== me.handle && canSee(me, from) ? from.handle : null,
        savedAt: new Date().toISOString(),
      });
    }
    return { items: wantsView(me) };
  }),

  on('removeWant', member, ({ me, params }) => {
    me.wants.splice(me.wants.indexOf(wantOf(me, params.id)), 1);
    return { items: wantsView(me) };
  }),

  on('installWant', { ...member, again: ({ me }) => myRackView(me) }, ({ me, params }) => {
    const want = wantOf(me, params.id);
    if (me.rack.items.some((item) => item.app.id === want.appId)) {
      me.wants.splice(me.wants.indexOf(want), 1);
    } else {
      putOnTop(me, appById(want.appId), '', creditable(me, want.from, want.appId));
      touch(me);
    }
    return myRackView(me);
  }),
];
