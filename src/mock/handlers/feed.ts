import { notificationsFor } from '../notify';
import { roundupFor } from '../roundup';
import { on } from '../router';
import { paginate } from '~/rules/paging';

const member = { access: 'member' } as const;

export const feedRoutes = [
  on('getRoundup', member, ({ me }) => roundupFor(me)),

  on('listNotifications', member, ({ me, query }) => paginate(notificationsFor(me), query)),

  on('markNotificationsRead', member, ({ me, body }) => {
    const upTo = Date.parse(body.upTo);
    for (const one of me.notifications) if (Date.parse(one.at) <= upTo) one.read = true;
    return null;
  }),
];
