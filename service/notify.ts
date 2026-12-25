import type { Notification, NotificationKind } from '~/api/contract/account';
import type { AppRef } from '~/api/contract/catalogue';
import type { PersonRef } from '~/api/contract/racks';
import { addToNotifications, type NotificationEntry } from '~/rules/group-notification';
import { token } from '~/rules/random';
import { type Db, first } from './db';
import type { Person } from './people';
import type { Change } from './router';

/** Records that `from` did something concerning `to`, unless `to` would rather not know. */
export async function notify(
  { db, now, after, push }: Change,
  to: string,
  kind: NotificationKind,
  from: Person,
  appId: string | null = null,
): Promise<void> {
  if (to === from.id) return;
  const wanted = await first<{ visible: boolean }>(
    db,
    `select may_see($1, (select f from people f where f.id = $3)) as visible from people p where p.id = $1 and (p.notify ->> $2)::boolean
       and not exists (select 1 from hidden_people h where h.person_id = p.id and h.other_id = $3)`,
    [to, kind, from.id],
  );
  if (!wanted) return;
  // Doing it again within the week only moves it to now.
  const again = await first(
    db,
    `delete from notifications where person_id = $1 and kind = $2 and actor_id = $3
       and app_id is not distinct from $4 and at > $5 returning id`,
    [to, kind, from.id, appId, new Date(now.getTime() - 7 * 86_400_000)],
  );
  await db.rows(
    'insert into notifications (id, person_id, kind, actor_id, app_id, at) values ($1, $2, $3, $4, $5, $6)',
    [`ntf_${token(12)}`, to, kind, from.id, appId, now],
  );
  // A device only buzzes for something new, from somebody they could then look up, block or mute.
  if (wanted.visible && !again) after(() => push.tell(to, kind));
}

interface Row {
  id: string;
  kind: NotificationKind;
  person: PersonRef;
  app: AppRef | null;
  at: Date;
  read: boolean;
}

/** More than anybody scrolls through. */
const MOST = 2000;

/**
 * What the person is shown, newest first: nothing from anyone they have since blocked or muted, or
 * whose rack they can no longer open. Those are left out of the count too.
 */
export async function notificationsFor(db: Db, me: Person): Promise<Notification[]> {
  const rows = await db.rows<Row>(
    `select * from (
       select n.id, n.kind, person_ref(p) as person, app_ref(a) as app, n.at, n.read, n.place
         from notifications n join people p on p.id = n.actor_id left join apps a on a.id = n.app_id
        where n.person_id = $1 and may_see($1, p)
          and not exists (select 1 from hidden_people h where h.person_id = $1 and h.other_id = p.id)
        order by n.at desc, n.place desc limit ${MOST}) newest
     order by at, place`,
    [me.id],
  );
  const people = new Map(rows.map((row) => [row.person.handle, row.person]));
  const apps = new Map(rows.flatMap((row) => (row.app ? [[row.app.id, row.app] as const] : [])));
  const entries: NotificationEntry[] = [];
  for (const { id, kind, person, app, at, read } of rows) {
    const event = { kind, from: person.handle, appId: app?.id ?? null, at: at.getTime() };
    // An entry is as read as the newest thing in it.
    addToNotifications(entries, event, id).read = read;
  }
  return entries
    .map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      people: entry.fromHandles.slice(0, 3).flatMap((handle) => people.get(handle) ?? []),
      othersCount: Math.max(0, entry.fromHandles.length - 3),
      app: entry.appId ? (apps.get(entry.appId) ?? null) : null,
      at: entry.at,
      read: entry.read,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
