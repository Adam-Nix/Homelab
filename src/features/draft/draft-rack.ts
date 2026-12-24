import type { AppRef, Cable } from '~/api/contract/catalogue';
import type { Finish } from '~/api/contract/racks';
import { categoryNames } from '~/messages/vocabulary';

/**
 * The rack a visitor puts together before having an account. It never leaves
 * this device until they sign up and choose to keep it.
 */
export interface DraftRack {
  /** Top of the rack first. */
  items: { app: AppRef; note: string }[];
  finish: Finish;
  /** The handle of whoever it has been held for. Nobody else is offered it. */
  owner?: string;
}

const storageKey = 'draft-rack';
/** Written as a record so that a new cable colour cannot be forgotten here. */
const cables: Record<Cable, true> = {
  red: true,
  orange: true,
  green: true,
  teal: true,
  blue: true,
  pink: true,
  brown: true,
  grey: true,
  white: true,
  lime: true,
};
const finishes: readonly unknown[] = ['charcoal', 'beige', 'blueprint', 'oxide'] satisfies Finish[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isName = (table: object, value: unknown) => typeof value === 'string' && Object.hasOwn(table, value);

/** Enough of an app to draw it. Anything less would break the rack. */
function isItem(value: unknown): value is DraftRack['items'][number] {
  if (!isRecord(value) || typeof value.note !== 'string' || !isRecord(value.app)) return false;
  const { id, name, category, cable, summary, slug } = value.app;
  return (
    [id, name, summary].every((part) => typeof part === 'string') &&
    (slug === null || typeof slug === 'string') &&
    isName(categoryNames, category) &&
    isName(cables, cable)
  );
}

/** Units are told apart by ID and by page name, so a repeat of either is dropped. */
function unique(items: DraftRack['items']) {
  const seen = new Set<string>();
  return items.filter(({ app }) => {
    const keys = [app.id, app.slug ?? app.id];
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

export function readDraft(): DraftRack | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (!isRecord(saved) || !Array.isArray(saved.items)) return null;
    const items = unique(saved.items.filter(isItem));
    // Nothing usable left of a rack that had something: better to start again.
    if (items.length === 0 && saved.items.length > 0) return null;
    return {
      items,
      finish: finishes.includes(saved.finish) ? (saved.finish as Finish) : 'charcoal',
      ...(typeof saved.owner === 'string' ? { owner: saved.owner } : {}),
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
