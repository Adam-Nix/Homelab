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

export function readDraft(): DraftRack | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (typeof saved !== 'object' || saved === null || !('items' in saved)) return null;
    return Array.isArray(saved.items) ? (saved as DraftRack) : null;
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
