import { appConfig } from '~/app.config';
import { plural } from '~/messages/plural';

export const messages = {
  pageTitle: (title: string) => `${title} · ${appConfig.name}`,
  skip: 'Skip to the main part',
  loading: 'Loading the page',
  tryAgain: 'Try again',
  goHome: 'Go to the home page',
  goExplore: 'Explore homelabs',
  reference: (code: string) => `If you report this, quote reference ${code}.`,
  sampleData: 'Sample data. Every person here is made up.',
  savedCopy: 'You’re looking at a saved copy from',
  nav: {
    label: 'Main',
    more: 'More',
    home: 'Home',
    myRack: 'My homelab',
    explore: 'Explore',
    wants: 'Want to try',
    roundup: 'Weekly roundup',
    roundupShort: 'Roundup',
    notifications: 'Notifications',
    settings: 'Settings',
    invite: 'Invite someone',
    moderation: 'Review queue',
    signIn: 'Sign in',
    signUp: 'Make your homelab',
    unread: (count: number) => plural(count, { one: 'new notification', other: 'new notifications' }),
  },
  footer: {
    label: 'About this site',
    help: 'Help',
    about: 'About',
    privacy: 'Privacy',
    terms: 'Terms',
    accessibility: 'Accessibility',
    changelog: 'Changelog',
    source: 'Source code',
  },
  /** Beside a button, when the session has ended under it. */
  signedOut: 'You’ve been signed out. Sign in again, then try once more.',
  offlineChange: 'You’re offline. Check your connection, then try again.',
  errors: {
    missing: {
      title: 'There’s nothing at this address',
      body: 'The page may have moved, or the link may be missing a letter.',
    },
    offline: {
      title: 'You’re offline',
      body: 'This page isn’t saved on this device. Your own homelab and the homelabs you looked at recently still open.',
    },
    signedOut: {
      title: 'Sign in to see this page',
      body: 'It belongs to an account, so we need to know it’s you. You’ll come straight back here.',
    },
    refused: {
      title: 'You don’t have access to this page',
      body: 'Your account isn’t set up for it. If you think it should be, ask whoever runs this site.',
    },
    tooMany: {
      title: 'Too many requests at once',
      body: 'We’ve paused for a moment. Wait a minute, then try again.',
    },
    broken: {
      title: 'This page didn’t load',
      body: 'Something went wrong on our side. Nothing of yours is lost.',
    },
  },
} as const;
