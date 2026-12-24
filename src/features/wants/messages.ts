import { plural } from '~/messages/plural';
import { possessive } from '~/features/rack/messages';

export const messages = {
  save: 'Want to try',
  onList: 'On your list',
  saved: (name: string) => `${name} is on your list`,
  notSaved: (name: string) => `${name} wasn’t saved. Try again in a moment.`,
  removed: (name: string) => `${name} is off your list`,
  notRemoved: (name: string) => `${name} is still on your list. Try again in a moment.`,
  page: {
    title: 'Want to try',
    intro: 'Apps you’ve saved, and where each idea came from.',
    listLabel: (count: number) => plural(count, { one: 'saved app', other: 'saved apps' }),
    from: 'From',
    fromRack: (name: string) => `${possessive(name)} rack`,
    noSource: 'No rack to credit',
    saved: 'Saved',
    install: 'Installed it',
    restored: (name: string) => `${name} is back on your list`,
    installLabel: (name: string) => `Installed it: ${name}`,
    remove: 'Remove',
    removeLabel: (name: string) => `Remove ${name} from your list`,
    installed: (app: string, from: string | null) =>
      from
        ? `${app} is at the top of your rack. ${from} gets the credit.`
        : `${app} is at the top of your rack.`,
    alreadyThere: (app: string) => `${app} was already in your rack, so it’s off this list.`,
    notInstalled: (name: string) =>
      `${name} wasn’t added to your rack. It’s still on your list. Try again in a moment.`,
    seeRack: 'See your rack',
    linkFailed: 'Your rack is still public. Try again in a moment.',
    emptyTitle: 'Nothing saved yet',
    emptyBody:
      'When you see an app in someone’s rack that you’d like to run, press “Want to try”. It waits here.',
  },
} as const;
