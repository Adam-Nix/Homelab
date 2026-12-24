import type { AppRef } from '~/api/contract/catalogue';
import type { Finish } from '~/api/contract/racks';

/**
 * The rack a visitor puts together before having an account. It never leaves
 * this device until they sign up and choose to keep it.
 */
export interface DraftRack {
  /** Top of the rack first. */
  items: { app: AppRef; note: string }[];
  finish: Finish;
}

const storageKey = 'draft-rack';
const finishes: readonly unknown[] = ['charcoal', 'beige', 'blueprint', 'oxide'] satisfies Finish[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Enough of an app to draw it. Anything less would break the rack. */
function isItem(value: unknown): value is DraftRack['items'][number] {
  if (!isRecord(value) || typeof value.note !== 'string' || !isRecord(value.app)) return false;
  const { id, name, category, cable, summary, slug } = value.app;
  return (
    [id, name, category, cable, summary].every((part) => typeof part === 'string') &&
    (slug === null || typeof slug === 'string')
  );
}

export function readDraft(): DraftRack | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!isRecord(saved) || !Array.isArray(saved.items)) return null;
    return {
      items: saved.items.filter(isItem),
      finish: finishes.includes(saved.finish) ? (saved.finish as Finish) : 'charcoal',
    };
  } catch {
    // Storage can be blocked or damaged. Either way there is no draft to show.
    return null;
  }
}

/** False when the browser will not store anything. The draft still works until the page closes. */
export function saveDraft(draft: DraftRack) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Nothing was stored, so there is nothing to clear.
  }
}
