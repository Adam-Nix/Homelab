import { listedPeople } from './access';
import { tally } from '~/rules/figures';

/** How many public racks run each app. */
export function popularity(): Map<string, number> {
  const ids = listedPeople().flatMap((person) => person.rack.items.map((item) => item.app.id));
  return new Map(tally(ids).map(({ key, count }) => [key, count]));
}
