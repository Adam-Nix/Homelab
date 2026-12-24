import { useEffect, useRef, useState } from 'react';
import { addInputFor } from '../add-app/custom-app';
import { usePrivacyCheck } from '../privacy-check/use-privacy-check';
import type { AppRef } from '~/api/contract/catalogue';
import type { MyRack } from '~/api/contract/racks';
import { appKey } from '~/offline/identity';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import {
  type DraftRack,
  claimDraft,
  clearHeldDraft,
  readHeldDraft,
  saveHeldDraft,
} from '../draft/draft-rack';

/** The visitor's draft as the edits that put it in the rack. */
export function draftEdits(draft: DraftRack, withNotes: boolean, accept: boolean): RackEdit[] {
  const items = draft.items.map(({ app, note }) => ({
    app,
    // Someone's own apps were already checked when they were typed in.
    input: { ...addInputFor(app, accept || app.slug === null), note: withNotes ? note : '' },
  }));
  const edits: RackEdit[] = items.length > 0 ? [{ kind: 'import', items }] : [];
  // The other finishes have to be unlocked, so they are not asked for here.
  if (draft.finish === 'beige') edits.push({ kind: 'rack', input: { finish: 'beige' } });
  return edits;
}

/** A note typed before signing up that its app had no room for, having one already. */
export interface Unwritten {
  app: AppRef;
  itemId: string;
  note: string;
  kept: string;
}

/** The item in the rack for an app picked before signing up. */
const inRack = (rack: MyRack, app: AppRef) => rack.items.find((item) => appKey(item.app) === appKey(app));

/** Puts the draft in the rack. Says how many of its apps are there, and which notes are not. */
async function importAll(
  { edit, rack: before }: Pick<MyRackState, 'edit' | 'rack'>,
  handle: string,
  withNotes: boolean,
  accept: boolean,
) {
  const draft = readHeldDraft(handle);
  if (!draft || draft.items.length === 0) return { there: 0, unwritten: [] };
  // What is there already is not sent again, nor is its note: that is settled below.
  const missing = draft.items.filter((item) => !inRack(before, item.app));
  let rack = before;
  for (const change of draftEdits({ ...draft, items: missing }, withNotes, accept)) {
    ({ rack } = await edit(change));
  }
  let there = 0;
  const unwritten: Unwritten[] = [];
  for (const { app, note } of draft.items) {
    const held = inRack(rack, app);
    if (!held) continue;
    there += 1;
    const wanted = note.trim();
    if (!wanted || held.note === wanted) continue;
    // Added while the draft was held, and written on since.
    if (held.note) unwritten.push({ app, itemId: held.id, note: wanted, kept: held.note });
    else if (withNotes) {
      await edit({ kind: 'note', itemId: held.id, note: wanted, acceptPrivacyWarning: accept });
    }
  }
  // Kept while anything typed is only here.
  if (there === draft.items.length && unwritten.length === 0) clearHeldDraft();
  return { there, unwritten };
}

/**
 * The import under way. Held here so that leaving the step and coming back
 * while it runs waits for it, and does not send it again.
 */
let running: ReturnType<typeof importAll> | null = null;

function importDraft(...args: Parameters<typeof importAll>) {
  running ??= importAll(...args).finally(() => {
    running = null;
  });
  return running;
}

/** Takes a note out of the draft once it has been used or let go, and the draft with the last one. */
function settled(handle: string, app: AppRef, noneLeft: boolean) {
  const draft = readHeldDraft(handle);
  if (!draft) return;
  if (noneLeft) clearHeldDraft();
  else
    saveHeldDraft({
      ...draft,
      owner: handle,
      items: draft.items.map((item) => (appKey(item.app) === appKey(app) ? { ...item, note: '' } : item)),
    });
}

/**
 * Signing up was how the visitor chose to keep their draft, so it goes in
 * without being asked for twice. It stays on the device until it is in. A note
 * that looks private is only sent when they say so.
 */
export function useDraftImport(mine: Pick<MyRackState, 'edit' | 'rack'>) {
  const { edit, rack } = mine;
  const { handle } = rack.owner;
  const [draft, setDraft] = useState(() => claimDraft(handle));
  const items = draft?.items ?? [];
  // Only notes that would go on by themselves are checked. One whose app has a note waits to be asked for.
  const pending = items
    .map((item, index) => ({ ...item, index }))
    .filter((item) => !inRack(rack, item.app)?.note);
  const privacy = usePrivacyCheck(...pending.map((item) => item.note));
  const [added, setAdded] = useState(0);
  const [unwritten, setUnwritten] = useState<Unwritten[]>([]);
  const [error, setError] = useState<unknown>(null);
  /** Set once an attempt has ended with the apps still not in the rack. */
  const [stuck, setStuck] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  async function attempt(work: () => Promise<boolean>) {
    setBusy(true);
    setError(null);
    try {
      setStuck(!(await work()));
    } catch (problem) {
      setError(problem);
      setStuck(true);
    }
    setBusy(false);
  }

  const send = async (withNotes: boolean, accept: boolean) => {
    const done = await importDraft(mine, handle, withNotes, accept);
    setAdded(done.there);
    setUnwritten(done.unwritten);
  };

  async function settle(one: Unwritten, use: boolean) {
    setBusy(true);
    setError(null);
    try {
      // The person has seen this note and asked for it, which is what accepting a warning means.
      if (use) await edit({ kind: 'note', itemId: one.itemId, note: one.note, acceptPrivacyWarning: true });
      const left = unwritten.filter((other) => other !== one);
      settled(handle, one.app, left.length === 0);
      setUnwritten(left);
    } catch (problem) {
      setError(problem);
    }
    setBusy(false);
  }
  const sendAll = (accept: true | undefined) => send(true, accept === true);
  // `save` never accepts a warning. Only `saveAnyway`, from its own button, does.
  const retry = () => attempt(() => privacy.save(sendAll));

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (items.length > 0) void retry();
  });

  function setNote(index: number, note: string) {
    if (!draft) return;
    const next = {
      ...draft,
      owner: handle,
      items: draft.items.map((item, i) => (i === index ? { ...item, note } : item)),
    };
    saveHeldDraft(next);
    setDraft(next);
  }

  return {
    pending,
    /** True when every app is in the rack and only notes are still out. */
    allIn: items.every((item) => inRack(rack, item.app)),
    added,
    unwritten,
    settle,
    error,
    stuck,
    busy,
    privacy,
    setNote,
    retry,
    saveAsTheyAre: () => attempt(() => privacy.saveAnyway(sendAll)),
    withoutNotes: () =>
      attempt(async () => {
        await send(false, false);
        return true;
      }),
  };
}
