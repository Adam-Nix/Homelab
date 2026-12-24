import { appConfig } from '~/app.config';
import { racks } from '~/messages/plural';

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
  install: {
    title: 'Keep your rack on your home screen',
    why: `${appConfig.name} then opens like any other app, and your rack still opens with no connection.`,
    add: 'Add to home screen',
    no: 'No thanks',
    added: 'Added to your home screen.',
    later: 'You can add it later from your browser’s menu.',
    steps: ['Tap the Share button in Safari.', 'Choose Add to Home Screen.', 'Tap Add.'],
  },
  push: {
    title: 'Push notifications',
    why: 'Get a message on this device when someone copies an app from your rack, follows you or joins with your invite. Nothing else is sent.',
    on: 'Turn on notifications',
    off: 'Turn off notifications',
    isOn: 'Notifications are on for this device.',
    isOff: 'Notifications are off for this device.',
    practice: 'Practice mode: your choice is kept, but no real message will arrive.',
    denied:
      'Notifications are blocked for this site. Allow them in your browser’s site settings, then come back.',
    unsupported:
      'This browser can’t receive notifications from websites. Everything is still listed on the Notifications page.',
    install: `On iPhone and iPad, notifications only work once ${appConfig.name} is on your Home Screen. In Safari, tap Share, then Add to Home Screen, and turn them on from there.`,
    noWorker: 'Notifications can’t be turned on here. Reload the page and try again.',
    failed: 'Notifications weren’t turned on. Check your connection and try again.',
    offFailed: 'Notifications weren’t turned off. Try again.',
    dismissed: 'Nothing was changed. You can turn them on whenever you like.',
  },
  offline: {
    title: 'Without a connection',
    lead: 'Parts of the site are kept on this device, so they open with no connection.',
    back: 'You’re back online.',
    retry: 'Try that page again',
    works: 'What still works',
    worksList: [
      'Your own rack opens, and changes you make are sent once you’re back online.',
      'Racks you looked at recently open, as they were when you saw them.',
      'Searching, following and signing in need a connection.',
    ],
    yours: 'Open your rack',
    racks: 'Racks saved on this device',
    looking: 'Looking for saved racks',
    found: (count: number) => `${racks(count)} saved on this device.`,
    none: 'No racks are saved on this device yet. Each one you open is kept for next time.',
    savedOn: 'Saved',
  },
} as const;
