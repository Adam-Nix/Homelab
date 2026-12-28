import { apps, plural } from '~/messages/plural';

export const messages = {
  title: 'Set up your homelab',
  progress: (step: number, of: number) => `Step ${step} of ${of}`,
  steps: ['Your apps', 'Your hardware', 'Who can see it', 'Your homelab'],
  publicForNow: 'Your homelab is public until you change that in step 3.',
  needsScript:
    'Setting up your homelab here needs JavaScript. It is off, or this page has not finished loading.',
  back: 'Back',
  skip: 'Skip this step',
  save: 'Save and carry on',
  carryOn: 'Carry on',
  apps: {
    lead: 'Pick what you run. Each one goes into your homelab as you press it.',
    common: 'Common apps',
    already: 'Already in your homelab',
    count: (count: number) => `${apps(count)} in your homelab.`,
    added: (name: string) => `${name} added to your homelab.`,
    removed: (name: string) => `${name} taken out.`,
    imported: (added: number, of: number, waiting: boolean) => {
      if (added < of) return `${added} of ${apps(of)} added to your homelab. The others weren’t.`;
      return waiting
        ? `${apps(added)} added. They’ll be sent later.`
        : `${apps(added)} added to your homelab.`;
    },
    notSaved: (name: string) => `The change to ${name} wasn’t saved.`,
    search: 'Find another app',
    compose: 'Paste a compose file',
    loading: 'Loading apps',
    failed: 'The list of apps didn’t load. You can carry on and add apps later.',
    draft: (count: number) =>
      `We added the ${plural(count, { one: 'app', other: 'apps' })} you picked before signing up.`,
    draftFailed: 'The apps you picked before signing up aren’t in your homelab yet.',
    noteKept: (name: string) => `${name} kept the note it had, so the one you typed before is not on it.`,
    noteNow: (note: string) => `On it now: ${note}`,
    noteTyped: (note: string) => `You typed: ${note}`,
    noteUse: (name: string) => `Use the typed note for ${name}`,
    noteDrop: (name: string) => `Let the typed note for ${name} go`,
    draftNotesHeld: 'Your apps are in your homelab. Notes you typed before signing up aren’t on them yet.',
    draftNotesRetry: 'Try saving the notes again',
    draftLeaveNotes: 'Leave the notes off',
    draftRetry: 'Try adding them again',
    draftNote: (name: string) => `Note for ${name}`,
    draftAsTheyAre: 'Save the notes as they are',
    draftWithoutNotes: 'Add them without their notes',
  },
  hardware: {
    lead: 'What it all runs on. You can add more machines, such as a Raspberry Pi, from your homelab page.',
    kind: 'Kind of machine',
    system: 'System',
    memory: 'Memory in GB (optional)',
    storage: 'Storage in TB (optional)',
    memoryError: 'Enter a whole number of GB from 1 to 4096, or leave it empty.',
    storageError: 'Enter a number of TB from 0 to 10000, or leave it empty.',
  },
  visibility: {
    legend: 'Show my homelab to',
    lead: 'You can change this whenever you like, in Settings.',
  },
  done: {
    lead: 'That’s your homelab. Press a unit to see its details.',
    empty: 'Your homelab is ready for its first app. You can add one from your homelab page.',
    share: 'Share',
    go: 'Go to your homelab',
    backTo: (handle: string) => `Back to @${handle}`,
    back: 'Back to where you were',
  },
  waiting: 'Saved on this device. It will be sent later.',
  unkept: 'Not sent yet. Keep this page open until it is.',
} as const;
