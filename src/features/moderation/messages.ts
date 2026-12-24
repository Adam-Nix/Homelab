import { plural } from '~/messages/plural';
import { possessive } from '~/features/rack/messages';

export const messages = {
  title: 'Review queue',
  waiting: (count: number) => `${plural(count, { one: 'report', other: 'reports' })} to decide`,
  waitingMore: (count: number) => `${count} shown, with more to load`,
  about: (name: string) => `Report about ${name}`,
  app: (name: string) => `About the app ${name}`,
  whole: 'About the whole rack',
  reason: 'Reason',
  detail: 'What the reporter wrote',
  noDetail: 'Nothing added',
  reported: 'Reported',
  note: (app: string) => `Note on ${app}`,
  noNote: (app: string) => `${app} has no note.`,
  bio: 'Profile text',
  appLeft: 'The app has left the rack since, and its note with it.',
  noBio: 'The profile text is empty.',
  /** Not a promise: the rack may since have been hidden. */
  openRack: (name: string) => `${possessive(name)} rack, if it can still be opened`,
  dismiss: 'Dismiss',
  dismissWill: 'Closes the report. Nothing on the rack changes.',
  clear: 'Clear the text',
  clearNoteWill: 'Removes the note. The app stays in the rack. You can’t undo this.',
  clearBioWill: 'Empties the profile text. You can’t undo this.',
  hide: 'Hide the rack',
  hideWill: 'Nobody else can see the rack. Asks you to confirm.',
  confirmTitle: (name: string) => `Hide ${possessive(name)} rack?`,
  confirmBody: (name: string) =>
    `Nobody but ${name} will be able to open it, and it leaves Explore. You can’t undo this from here.`,
  confirm: 'Hide the rack',
  cancel: 'Keep it visible',
  done: {
    dismiss: (name: string) => `Report about ${name} dismissed`,
    'clear-note': (name: string) => `Text cleared on ${possessive(name)} rack`,
    'hide-rack': (name: string) => `${possessive(name)} rack is hidden`,
  },
  failed: 'That didn’t go through, so the report is still open. Try again in a moment.',
  alreadyDecided: 'Someone else has already decided that one.',
  more: 'Show more',
  moreFailed: 'The next reports didn’t load. Try again in a moment.',
  emptyTitle: 'Nothing to review',
  emptyBody: 'New reports appear here.',
  refused: {
    title: 'The review queue is for moderators',
    body: 'Your account isn’t set up to decide reports.',
  },
} as const;
