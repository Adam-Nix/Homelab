import type { AddItem } from '~/api/contract/racks';
import { Cable } from '~/api/contract/catalogue';
import type { AppRef } from '~/api/contract/catalogue';
import { canSee } from './access';
import { notify } from './notify';
import { invalidField, taken } from './problems';
import { token } from './prng';
import type { ItemRecord, PersonRecord } from './records';
import { screen } from './screen';
import { store } from './store';
import { fold } from './views';

/** Marks the rack as changed, which gives it a new ETag. */
export function touch(person: PersonRecord): void {
  person.rack.version += 1;
  person.rack.updatedAt = new Date().toISOString();
}

export function screenItem(input: AddItem, prefix = ''): void {
  screen(
    [
      [`${prefix}note`, input.note],
      [`${prefix}custom.name`, input.custom?.name],
      [`${prefix}custom.summary`, input.custom?.summary],
    ],
    input.acceptPrivacyWarning,
  );
}

const cableFor = (name: string) => {
  let hash = 0;
  for (const char of fold(name)) hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) >>> 0;
  return Cable.options[hash % Cable.options.length] ?? 'grey';
};

/**
 * The app with this id, if `me` may point at it: a catalogue app, or one they typed in. Another
 * person’s typed-in app is theirs, and goes when their account does.
 */
export function usableApp(me: PersonRecord, id: string): AppRef | undefined {
  const app = store().apps.get(id);
  return app && (app.slug !== null || store().appOwners.get(id) === me.handle) ? app : undefined;
}

/** The app an `AddItem` names, and whether the rack already has it. */
export function resolveApp(me: PersonRecord, input: AddItem, prefix = '') {
  if ((input.appId === undefined) === (input.custom === undefined)) {
    throw invalidField(`${prefix}appId`, 'Choose an app, or describe one of your own.');
  }
  if (input.custom) {
    const { name, category, summary = '', caution = null } = input.custom;
    const app: AppRef = {
      id: `own_${token(12)}`,
      slug: null,
      name,
      summary,
      category,
      cable: cableFor(name),
      caution,
    };
    return { app, inRack: me.rack.items.some((item) => fold(item.app.name) === fold(name)) };
  }
  const app = usableApp(me, input.appId ?? '');
  if (!app) throw invalidField(`${prefix}appId`, 'That app is not one we know.');
  return { app, inRack: me.rack.items.some((item) => item.app.id === app.id) };
}

/** Whose rack the idea came from, if the viewer can see that rack and it runs the app. */
export function creditable(me: PersonRecord, handle: string | null | undefined, appId: string) {
  const from = handle ? store().people.get(handle) : undefined;
  if (!from || from.handle === me.handle || !canSee(me, from)) return null;
  return from.rack.items.some((item) => item.app.id === appId) ? from : null;
}

/** Puts an app at the top of the rack. */
export function putOnTop(me: PersonRecord, app: AppRef, note: string, from: PersonRecord | null): void {
  const item: ItemRecord = {
    id: `itm_${token(12)}`,
    app,
    note,
    addedAt: new Date().toISOString(),
    creditedTo: from?.handle ?? null,
  };
  store().apps.set(app.id, app);
  if (app.slug === null) store().appOwners.set(app.id, me.handle);
  me.rack.items.unshift(item);
  // An app that is running again is neither wanted nor stopped.
  me.rack.stopped = me.rack.stopped.filter((stopped) => stopped.app.id !== app.id);
  me.wants = me.wants.filter((want) => want.appId !== app.id);
  if (from) notify(from, 'copied', me, app.id);
}

export function addItem(me: PersonRecord, input: AddItem): void {
  screenItem(input);
  const { app, inRack } = resolveApp(me, input);
  if (inRack) throw taken('That app is already in your rack.');
  putOnTop(me, app, input.note ?? '', creditable(me, input.creditedTo, app.id));
  touch(me);
}

/** All or nothing: every entry is checked first. Apps already there are left alone. */
export function importItems(me: PersonRecord, inputs: AddItem[]): void {
  const seen = new Set<string>();
  const fresh = inputs.flatMap((input, index) => {
    screenItem(input, `items.${index}.`);
    const { app, inRack } = resolveApp(me, input, `items.${index}.`);
    const key = app.slug === null && input.custom ? `name:${fold(app.name)}` : app.id;
    if (inRack || seen.has(key)) return [];
    seen.add(key);
    return [{ input, app }];
  });
  // Added from the last to the first, so that the first given ends up on top.
  for (const { input, app } of fresh.reverse()) {
    putOnTop(me, app, input.note ?? '', creditable(me, input.creditedTo, app.id));
  }
  if (fresh.length > 0) touch(me);
}
