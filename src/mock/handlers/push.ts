import { notFound } from '~/rules/problems';
import { token } from '~/rules/random';
import { on } from '../router';
import { store } from '../store';

/** A sample key of the right shape. Nothing is ever sent to it. */
const SAMPLE_PUSH_KEY = Buffer.from([4, ...Array.from({ length: 64 }, (_, index) => index + 1)]).toString(
  'base64url',
);

export const pushRoutes = [
  on('getPushKey', { access: 'visitor' }, () => ({ publicKey: SAMPLE_PUSH_KEY })),

  on('subscribePush', { access: 'member' }, ({ me, body }) => {
    const { pushSubscriptions } = store();
    const existing = [...pushSubscriptions].find(
      ([, one]) => one.handle === me.handle && one.endpoint === body.endpoint,
    );
    const id = existing?.[0] ?? `push_${token(12)}`;
    pushSubscriptions.set(id, { handle: me.handle, endpoint: body.endpoint });
    return { id };
  }),

  on('unsubscribePush', { access: 'member' }, ({ me, params }) => {
    const { pushSubscriptions } = store();
    if (pushSubscriptions.get(params.id)?.handle !== me.handle) throw notFound();
    pushSubscriptions.delete(params.id);
    return null;
  }),
];
