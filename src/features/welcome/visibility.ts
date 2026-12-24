import type { Visibility } from '~/api/contract/racks';

/** The three choices, worded the same in the first run and in Settings. */
export const visibilityOptions: { value: Visibility; label: string; hint: string }[] = [
  { value: 'public', label: 'Everyone', hint: 'Anyone can see it, and it can appear in Explore.' },
  {
    value: 'link',
    label: 'People with the link',
    hint: 'Only someone who has your private link. It isn’t listed or counted.',
  },
  {
    value: 'private',
    label: 'Only you',
    hint: 'Your page, picture and badge stop working for everyone else.',
  },
];
