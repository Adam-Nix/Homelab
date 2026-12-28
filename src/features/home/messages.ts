import { appConfig } from '~/app.config';
import { apps, people } from '~/messages/plural';

export const messages = {
  intro: 'This homelab is yours to change. No account needed.',
  yours: {
    text: 'You’re signed in. Your own homelab is the one other people see.',
    action: 'Go to your homelab',
    practice: 'This one is for trying things out. It stays on this device.',
  },
  rack: {
    label: (count: number) => `Your practice homelab, ${apps(count)}`,
    empty: 'The homelab is empty. Add an app and it lands in the top slot.',
    noScript: 'Changing the homelab needs JavaScript.',
    hint: 'Open an app to move it, write a note or take it out.',
    blocked: 'Your browser won’t store this homelab, so it lasts until you close the page.',
  },
  add: {
    title: 'Add an app',
    inRack: ', already in the homelab',
    search: 'Search for another app',
    searching: 'Loading the search box',
    searchFailed: 'The search box didn’t load. Reload the page to try again.',
    added: (name: string) => `${name} added at the top`,
  },
  finish: {
    legend: 'Homelab finish',
    more: 'There are two more finishes for people who invite someone or join through an invitation.',
  },
  editor: {
    moves: 'Position',
    up: 'Move up',
    down: 'Move down',
    top: 'Move to top',
    moved: (name: string, position: number, total: number) => `${name} is now ${position} of ${total}`,
    note: 'Why it’s here (optional)',
    save: 'Save note',
    saveAnyway: 'Save anyway',
    saved: 'Note saved on this device.',
    secret: 'That looks like a key or a password. Take it out to save the note.',
    private:
      'That looks like it could be an address or other private detail. Others will see it if you publish this homelab.',
    remove: 'Take out of homelab',
    removed: (name: string) => `${name} taken out`,
    restored: (name: string) => `${name} is back in your homelab.`,
  },
  keep: {
    title: 'Keep this homelab',
    action: 'Keep this homelab',
    adds: 'An account gives it a page you can share, keeps it if you clear this browser, and lets you compare it with other homelabs.',
    privacy:
      'Until then it is saved on this device and we don’t receive it. Searching for an app sends what you type in the search box.',
  },
  gaveUp: {
    title: 'What people gave up on',
    figures: 'Counted from public homelabs.',
    single: (minimum: number) =>
      `A figure needs ${people(minimum)} who stopped, and these don’t have that many yet. So here is what one person said about each.`,
    mixed: (minimum: number) =>
      `Figures are counted from public homelabs. Where fewer than ${people(minimum)} stopped an app, you get what one person said instead.`,
    figure: (count: number, basis: number, app: string, reason: string) =>
      `${count} of ${people(basis)} who stopped ${app} said: ${reason.toLowerCase()}.`,
    stopped: (name: string) => `${name} stopped`,
  },
  example: {
    title: (name: string) => `What ${name} runs`,
    count: (count: number) => `${apps(count)}, newest first.`,
    link: (name: string) => `See everything ${name} runs`,
  },
  never: {
    title: `What ${appConfig.name} never does`,
    items: [
      {
        what: 'It never connects to your server.',
        more: 'You type in or paste what you want to show. There is nothing to install.',
      },
      {
        what: 'It doesn’t track you.',
        more: 'No analytics, no advertising and no tracking cookies.',
      },
      {
        what: 'It never asks for addresses.',
        more: 'No IP addresses, hostnames, domains, ports, exact versions or locations. A note that seems to hold an address, domain, email address or port gets a warning, and one that seems to hold a key or password isn’t saved.',
      },
    ],
  },
  failed: {
    offline: 'You’re offline, so this part didn’t load.',
    broken: 'This part didn’t load.',
    retry: 'Try again',
    loading: 'Loading',
  },
} as const;
