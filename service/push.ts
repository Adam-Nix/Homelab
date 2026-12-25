import type { Pool } from 'pg';
import { WebPushError, generateVAPIDKeys, sendNotification } from 'web-push';
import type { NotificationKind } from '~/api/contract/account';
import { type Db, direct, first, one } from './db';

export interface Push {
  publicKey: string;
  /** Tells every device of this person that something happened, and never what or who. */
  tell: (personId: string, kind: NotificationKind) => Promise<void>;
}

/**
 * The browser makers' own push services. A subscription is an address this server will send to, so
 * without this list anybody could have it call machines on the owner's home network.
 */
const services = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
];

export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username } = new URL(endpoint);
  if (protocol !== 'https:' || port || username) return false;
  return services.some((one) => (one.startsWith('.') ? hostname.endsWith(one) : hostname === one));
}

interface Keys {
  publicKey: string;
  privateKey: string;
}

/** Made once and kept: with new keys every browser would have to subscribe again. */
async function keysFrom(db: Db): Promise<Keys> {
  await db.rows(`insert into service_keys (name, value) values ('push', $1) on conflict do nothing`, [
    JSON.stringify(generateVAPIDKeys()),
  ]);
  return (await one<{ value: Keys }>(db, `select value from service_keys where name = 'push'`)).value;
}

export async function createPush(pool: Pool, site: string): Promise<Push> {
  const db = direct(pool);
  const keys = await keysFrom(db);
  // Push services want to know whom to ask about trouble, and take only these two kinds of address.
  const subject = site.startsWith('https:') ? site : 'mailto:nobody@example.com';
  return {
    publicKey: keys.publicKey,
    async tell(personId, kind) {
      const wanted = await first(db, `select 1 from people where id = $1 and (notify ->> 'push')::boolean`, [
        personId,
      ]);
      if (!wanted) return;
      const devices = await db.rows<{ id: string; endpoint: string; p256dh: string; auth: string }>(
        'select id, endpoint, p256dh, auth from push_subscriptions where person_id = $1',
        [personId],
      );
      for (const { id, endpoint, p256dh, auth } of devices) {
        try {
          await sendNotification(
            { endpoint, keys: { p256dh, auth } },
            JSON.stringify({ kind, url: '/notifications' }),
            { vapidDetails: { subject, ...keys }, TTL: 86_400, timeout: 10_000 },
          );
        } catch (error) {
          const status = error instanceof WebPushError ? error.statusCode : 0;
          // Gone for good: the browser ended it.
          if (status === 404 || status === 410) {
            await db.rows('delete from push_subscriptions where id = $1', [id]);
          } else console.warn(`A push message was not taken (${status || 'no answer'})`);
        }
      }
    },
  };
}
