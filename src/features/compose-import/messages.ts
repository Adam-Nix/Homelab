import { appConfig } from '~/app.config';
import { apps, plural } from '~/messages/plural';
import type { ReadResult } from './read-images';

const kilobytes = appConfig.compose.maxBytes / 1024;

export type ImportError = Extract<ReadResult, { ok: false }>['error'] | 'empty' | 'catalogue' | 'file';

const emptied = 'The box has been emptied.';

export const messages = {
  title: 'Import from Docker Compose',
  signedOut: {
    title: 'Sign in to add what you shared',
    body: 'We don’t keep what you shared, so share it again after you sign in.',
  },
  intro: 'Bring your apps over from a compose.yaml file.',
  field: 'Your Compose file',
  privacy:
    'This is read on your device. Only the image names are used, to find the apps. Nothing you paste is sent, saved or logged, and the box is emptied straight afterwards.',
  find: 'Find my apps',
  choose: 'Choose a file',
  drop: 'You can also drop a file on the box.',
  reading: 'Reading the file…',
  errors: {
    empty: 'Paste a Compose file or choose one first.',
    'too-big': `That file is over ${kilobytes} KB, which is more than a Compose file needs. ${emptied}`,
    'too-many-services': `That file has more than ${appConfig.compose.maxServices} services. Split it and import each part. ${emptied}`,
    'too-complex': `That file repeats itself too many times to read safely. ${emptied}`,
    unreadable: `That couldn’t be read as YAML. Check the indentation and try again. ${emptied}`,
    'no-services': `There’s no services section in that, so it may not be a Compose file. ${emptied}`,
    timeout: `That file took too long to read, so we stopped. ${emptied}`,
    'no-reader':
      'The part that reads files didn’t load, so nothing was read. What you pasted is still here. Try again.',
    catalogue: 'The app list didn’t load, so nothing was read. It needs a connection. Try again.',
    file: 'That file couldn’t be opened. Try another, or paste its contents.',
  } satisfies Record<ImportError, string>,
  review: {
    title: (count: number) =>
      count === 0 ? 'No apps we know in that file' : `Found ${apps(count)}. Tick the ones to add.`,
    nothingNew: 'Nothing new to add',
    nothingYet: 'Nothing is added until you tick it and press the button.',
    tickAll: 'Tick all',
    untickAll: 'Untick all',
    add: (count: number) => (count === 0 ? 'Add ticked apps' : `Add ${apps(count)}`),
    none: 'Tick at least one app first.',
    owned: 'Already in your homelab',
    ownedNote: (count: number) =>
      `${plural(count, { one: 'app is', other: 'apps are' })} already there, so we’ve left ${count === 1 ? 'it' : 'them'} out.`,
    unmatched: 'Images we don’t recognise',
    unmatchedNote: 'Add any that matter by hand. Databases and helpers can usually be left out.',
    byHand: 'Add by hand',
    byHandName: (image: string) => `Add by hand: ${image}`,
    again: 'Start again',
  },
  done: (count: number) => `Added ${apps(count)} to your homelab.`,
  doneWaiting: (count: number) => `Added ${apps(count)}. They’ll be sent later.`,
  failed: 'The apps weren’t added. Your ticks are still here, so try again.',
  back: 'Back to your homelab',
  linkFailed: 'That wasn’t saved. Try again in a moment.',
  nothingShared: 'Nothing was shared with us. Paste your file here.',
} as const;
