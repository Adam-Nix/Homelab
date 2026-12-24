import { appConfig } from '~/app.config';
import type { Category } from '~/api/contract/catalogue';
import type { RackItem } from '~/api/contract/racks';

/** What an item is called in the address bar: its page name, or its ID when it has none. */
export const itemKey = (item: RackItem) => item.app.slug ?? item.id;

export function isNew(item: RackItem, now: number) {
  return now - Date.parse(item.addedAt) < appConfig.newMarkDays * 86_400_000;
}

/** The front panel an app gets, by what kind of machine it would be in a real rack. */
const faces: Record<Category, 'drives' | 'ports' | 'vents' | 'mesh'> = {
  media: 'drives',
  photos: 'drives',
  files: 'drives',
  backups: 'drives',
  cameras: 'drives',
  network: 'ports',
  'remote-access': 'ports',
  'smart-home': 'ports',
  automation: 'ports',
  passwords: 'mesh',
  documents: 'mesh',
  reading: 'mesh',
  household: 'mesh',
  monitoring: 'vents',
  dashboards: 'vents',
  development: 'vents',
  other: 'vents',
};
export const faceFor = (category: Category) => faces[category];
