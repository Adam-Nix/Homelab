/**
 * Every number worked out from many racks is worked out here, so that one file
 * describes the rule for the real service: a figure says how many public racks
 * (or people with a public rack) back it, and below the minimum no number is
 * sent at all.
 */
import type { StopReason } from '~/api/contract/catalogue';
import type { SetupSize } from '~/api/contract/racks';

export interface Withheld {
  status: 'not-enough-data';
  minimum: number;
}
export type Backed<T> = ({ status: 'ok'; basis: number } & T) | Withheld;

const gate = <T>(basis: number, minimum: number, value: () => T): Backed<T> =>
  basis < minimum ? { status: 'not-enough-data', minimum } : { status: 'ok', basis, ...value() };

export function figure(value: number, basis: number, minimum: number): Backed<{ value: number }> {
  return gate(basis, minimum, () => ({ value }));
}

/** How often each key appears, most frequent first, ties in key order. */
export function tally<T extends string>(keys: Iterable<T>): { key: T; count: number }[] {
  const counts = new Map<T, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/**
 * A ranked list over `groups`, one group for each rack or person counted.
 * A key counts once per group, however often it appears in it.
 */
export function ranked<T extends string>(
  groups: Iterable<T>[],
  basis: number,
  minimum: number,
  limit = 6,
): Backed<{ items: { key: T; count: number }[] }> {
  return gate(basis, minimum, () => ({
    items: tally(groups.flatMap((group) => [...new Set(group)])).slice(0, limit),
  }));
}

/** One entry per person who stopped the app; those who gave no reason still count towards the basis. */
export function reasonBreakdown(
  reasons: (StopReason | null)[],
  minimum: number,
): Backed<{ items: { key: StopReason; count: number }[] }> {
  return gate(reasons.length, minimum, () => ({
    items: tally(reasons.filter((reason) => reason !== null)),
  }));
}

/** Small is 1 to 5 apps, medium 6 to 15, large 16 or more. */
export function sizeOf(apps: number): SetupSize {
  if (apps >= 16) return 'large';
  return apps >= 6 ? 'medium' : 'small';
}

const BANDS: Record<SetupSize, number> = { small: 0, medium: 1, large: 2 };

/** Similar: at least two apps in common and at most one size band apart. */
export function isSimilar(mine: ReadonlySet<string>, theirs: ReadonlySet<string>): boolean {
  let shared = 0;
  for (const id of theirs) if (mine.has(id)) shared += 1;
  return shared >= 2 && Math.abs(BANDS[sizeOf(mine.size)] - BANDS[sizeOf(theirs.size)]) <= 1;
}
