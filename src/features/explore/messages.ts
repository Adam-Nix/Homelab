import { apps, racks } from '~/messages/plural';

export const messages = {
  title: 'Explore racks',
  description: 'Search what people run at home, by app, hardware, size of setup and purpose.',
  intro: 'What people run at home. Narrow it down to setups like yours.',
  search: 'Search racks and apps',
  submit: 'Search',
  filters: 'Filters',
  filtersOn: (count: number) => `Filters (${count} on)`,
  app: 'Runs the app',
  hardware: 'Hardware',
  size: 'Size of setup',
  purpose: 'Purpose',
  any: 'Any',
  active: 'Filters in use',
  chip: {
    q: (value: string) => `Search: “${value}”`,
    app: (value: string) => `App: ${value}`,
    hardware: (value: string) => `Hardware: ${value}`,
    size: (value: string) => `Size: ${value}`,
    purpose: (value: string) => `Purpose: ${value}`,
  },
  remove: (label: string) => `Remove filter ${label}`,
  clear: 'Clear filters',
  browse: 'Browse by purpose',
  matchingApps: 'Apps that match',
  results: 'Racks',
  shown: (count: number, more: boolean) =>
    count === 0
      ? 'No racks match.'
      : more
        ? `Showing ${racks(count)}. There are more.`
        : `Showing ${racks(count)}.`,
  updating: 'Looking.',
  more: 'Show more',
  nextPage: 'Next racks',
  firstPage: 'Back to the first racks',
  moreFailed: 'The next racks didn’t load. Try “Show more” again.',
  failed: {
    title: 'The racks didn’t load',
    body: 'Check your connection, then try again. Your filters are kept.',
  },
  empty: {
    title: 'No racks match',
    loosen: (label: string) => `Try removing this filter: ${label}.`,
    nobody: 'Nobody has a public rack yet.',
    action: 'Remove that filter',
  },
  row: {
    appCount: apps,
    inCommon: (count: number) =>
      count === 0 ? 'Nothing in common with you yet' : `${apps(count)} in common with you`,
    more: (count: number) => `and ${count} more`,
    topApps: (name: string) => `Some of what ${name} runs`,
    noApps: 'No apps in this rack yet.',
    sample: 'Made-up person',
    memory: (gb: number) => `${gb} GB memory`,
    storage: (tb: number) => `${tb} TB storage`,
  },
} as const;
