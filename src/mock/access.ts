import { notFound } from '~/rules/problems';
import type { PersonRecord } from './records';
import { store } from './store';

export type Access = 'visitor' | 'member' | 'moderator';

/** Public and not hidden: the only racks that lists, figures and feeds may draw on. */
export const isListed = (owner: PersonRecord) =>
  owner.rack.visibility === 'public' && !owner.rack.hiddenByModerator;

export const listedPeople = () => [...store().people.values()].filter(isListed);

/**
 * Whether the viewer may open this rack. Called without a key, it is also the rule
 * for naming people: nobody is told who someone is unless they could open that
 * person's public rack. Lists keep what they stored, so a name comes back when
 * the rack does.
 */
export function canSee(viewer: PersonRecord | null, owner: PersonRecord, key?: string): boolean {
  if (viewer?.handle === owner.handle) return true;
  if (viewer && owner.blocked.includes(viewer.handle)) return false;
  if (owner.rack.hiddenByModerator) return false;
  if (owner.rack.visibility === 'link') return key === owner.rack.linkKey;
  return owner.rack.visibility === 'public';
}

/** Unknown, private, hidden, blocked and wrong key all look exactly the same. */
export function visiblePerson(viewer: PersonRecord | null, handle: string, key?: string): PersonRecord {
  const owner = store().people.get(handle);
  if (!owner || !canSee(viewer, owner, key)) throw notFound();
  return owner;
}

/** True when the viewer has hidden this person or been blocked by them. */
export const isSetApart = (viewer: PersonRecord | null, other: PersonRecord) =>
  viewer !== null &&
  (viewer.blocked.includes(other.handle) ||
    viewer.muted.includes(other.handle) ||
    other.blocked.includes(viewer.handle));
