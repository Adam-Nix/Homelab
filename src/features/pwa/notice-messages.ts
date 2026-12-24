/** Words any page may need. The rest is apart, so that not every page has to carry it. */
export const messages = {
  update: {
    ready: 'A new version is ready.',
    reload: 'Reload now',
    later: 'Later',
    unsaved: 'You’ve typed something that isn’t saved. Save it first, or reload and lose it.',
    reloadAnyway: 'Reload and lose it',
  },
  saved: {
    page: 'You’re looking at a page saved on this device on',
    offline: 'You’re offline. Some pages won’t open until you’re back.',
  },
} as const;
