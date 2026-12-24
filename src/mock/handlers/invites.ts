import { notFound } from '../problems';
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

  on('previewInvite', { access: 'visitor' }, ({ params }) => {
    const from = [...store().people.values()].find((person) => person.invite.code === params.code);
    if (!from) throw notFound();
    return { code: params.code, from: personRef(from) };
  }),
];
