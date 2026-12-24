import { useEffect, useRef, useState } from 'react';
import type { MyRackState, RackEdit } from '~/offline/rack-edit';
import { type DraftRack, clearDraft, readDraft } from '../draft/draft-rack';

/** The visitor's draft as the edits that put it in the rack. */
export function draftEdits(draft: DraftRack, withNotes: boolean, accept: boolean): RackEdit[] {
  const items = draft.items.map(({ app, note }) => ({
    app,
    input: {
      ...(app.slug ? { appId: app.id } : { custom: { name: app.name, category: app.category } }),
      note: withNotes ? note : '',
      ...(accept ? { acceptPrivacyWarning: true } : {}),
    },
  }));
  const edits: RackEdit[] = items.length > 0 ? [{ kind: 'import', items }] : [];
  // The other finishes have to be unlocked, so they are not asked for here.
  if (draft.finish === 'beige') edits.push({ kind: 'rack', input: { finish: 'beige' } });
  return edits;
}

interface Imported {
  added: number;
  error: unknown;
}

/**
 * Signing up was how the visitor chose to keep their draft, so it goes in
 * without being asked for twice. It stays on the device until it is in.
 */
export function useDraftImport(edit: MyRackState['edit']) {
  const [result, setResult] = useState<Imported | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  async function run(withNotes = true, accept = false) {
    const draft = readDraft();
    if (!draft || draft.items.length === 0) return;
    setBusy(true);
    try {
      for (const change of draftEdits(draft, withNotes, accept)) await edit(change);
      clearDraft();
      setResult({ added: draft.items.length, error: null });
    } catch (error) {
      setResult({ added: 0, error });
    }
    setBusy(false);
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  });

  return { result, busy, retry: run };
}
