import { visiblePerson } from '../access';
import { notify } from '../notify';
import { invalidField } from '~/rules/problems';
import type { PersonRecord } from '../records';
import { on } from '../router';
import { appById, refsFor } from '../views';
import { catalogueApp } from './catalogue';

const member = { access: 'member' } as const;

export const followingView = (me: PersonRecord) => ({
  people: refsFor(me, me.followsPeople),
  apps: me.followsApps.map(appById),
});

const without = (list: string[], value: string) => list.filter((one) => one !== value);

export const followingRoutes = [
  on('getFollowing', member, ({ me }) => followingView(me)),

  on('followPerson', member, ({ me, params }) => {
    if (params.handle === me.handle) throw invalidField('handle', 'You cannot follow yourself.');
    const other = visiblePerson(me, params.handle);
    if (me.blocked.includes(other.handle)) throw invalidField('handle', 'Unblock them first.');
    if (!me.followsPeople.includes(other.handle)) {
      me.followsPeople.push(other.handle);
      notify(other, 'followed', me);
    }
    return followingView(me);
  }),

  on('unfollowPerson', member, ({ me, params }) => {
    me.followsPeople = without(me.followsPeople, params.handle);
    return followingView(me);
  }),

  on('followApp', member, ({ me, params }) => {
    const { id } = catalogueApp(params.slug);
    if (!me.followsApps.includes(id)) me.followsApps.push(id);
    return followingView(me);
  }),

  on('unfollowApp', member, ({ me, params }) => {
    me.followsApps = without(me.followsApps, catalogueApp(params.slug).id);
    return followingView(me);
  }),
];
