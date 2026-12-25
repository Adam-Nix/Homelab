import { notFound } from '~/rules/problems';
import { on } from '../router';
import { store } from '../store';
import { personRef } from '../views';
import { finishesUnlocked } from './my-rack';

export const inviteRoutes = [
  on('getInvite', { access: 'member' }, ({ me }) => ({
    code: me.invite.code,
    joined: me.invite.joined,
    finishesUnlocked: finishesUnlocked(me),
  })),

  on('previewInvite', { access: 'visitor' }, ({ me, params }) => {
    const from = [...store().people.values()].find((person) => person.invite.code === params.code);
    // The sender handed the code out, so it names them even if their rack is not
    // public. Never to someone they have blocked.
    if (!from || (me && from.blocked.includes(me.handle))) throw notFound();
    return { code: params.code, from: personRef(from) };
  }),
];
