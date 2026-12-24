import { apps, plural } from '~/messages/plural';

export const messages = {
  title: 'Set up your rack',
  progress: (step: number, of: number) => `Step ${step} of ${of}`,
  steps: ['Your apps', 'Your hardware', 'Who can see it', 'Your rack'],
  publicForNow: 'Your rack is public until you change that in step 3.',
  needsScript:
    'Setting up your rack here needs JavaScript. It is off, or this page has not finished loading.',
  back: 'Back',
  skip: 'Skip this step',
  save: 'Save and carry on',
  carryOn: 'Carry on',
  apps: {
    lead: 'Pick what you run. Each one goes into your rack as you press it.',
    common: 'Common apps',
    already: 'Already in your rack',
    count: (count: number) => `${apps(count)} in your rack.`,
    added: (name: string) => `${name} added to your rack.`,
    removed: (name: string) => `${name} taken out.`,
    search: 'Find another app',
    compose: 'Paste a compose file',
    loading: 'Loading apps',
    failed: 'The list of apps didn’t load. You can carry on and add apps later.',
    draft: (count: number) =>
      `We added the ${plural(count, { one: 'app', other: 'apps' })} you picked before signing up.`,
    draftFailed: 'The apps you picked before signing up aren’t in your rack yet.',
    draftRetry: 'Try adding them again',
    draftNote: (name: string) => `Note for ${name}`,
    draftAsTheyAre: 'Save the notes as they are',
    draftWithoutNotes: 'Add them without their notes',
  },
  hardware: {
    lead: 'What it all runs on. You can add more machines later.',
    kind: 'Kind of machine',
    system: 'System',
    memory: 'Memory in GB (optional)',
    storage: 'Storage in TB (optional)',
    memoryError: 'Enter a whole number of GB from 1 to 4096, or leave it empty.',
    storageError: 'Enter a number of TB from 0 to 10000, or leave it empty.',
  },
  visibility: {
    legend: 'Show my rack to',
    lead: 'You can change this whenever you like, in Settings.',
  },
  done: {
    lead: 'That’s your rack. Press a unit to see its details.',
    empty: 'Your rack is ready for its first app. You can add one from your rack page.',
    share: 'Share',
    go: 'Go to your rack',
  },
  waiting: 'Saved on this device. It will be sent when you’re back online.',
} as const;
