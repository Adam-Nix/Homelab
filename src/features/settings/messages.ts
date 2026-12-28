import type { NotificationKind } from '~/api/contract/account';
import type { Preferences } from '~/app/preferences';
import { plural } from '~/messages/plural';

type Options<K extends keyof Preferences> = Record<Preferences[K], string>;

const theme: Options<'theme'> = { system: 'Match this device', light: 'Light', dark: 'Dark' };
const contrast: Options<'contrast'> = { system: 'Match this device', more: 'High', standard: 'Standard' };
const motion: Options<'motion'> = { system: 'Match this device', less: 'Less', full: 'Full' };
const text: Options<'text'> = { standard: 'Standard', large: 'Large', larger: 'Larger', largest: 'Largest' };
const spacing: Options<'spacing'> = { standard: 'Standard', extra: 'Extra' };

export const messages = {
  title: 'Settings',
  nav: 'On this page',
  saved: 'Saved.',
  needsScript:
    'Saving and changing things here needs JavaScript. It is off, or this page has not finished loading.',
  save: 'Save',
  profile: {
    title: 'Profile',
    name: 'Display name',
    nameError: 'Enter a display name of 2 to 40 characters.',
    bio: 'About your setup',
    bioHint: 'Up to 400 characters. Shown on your homelab. Leave out addresses, domains and keys.',
    handle: 'Handle',
    handleWhy: 'It can’t be changed, because links to your homelab and credits from other people use it.',
    save: 'Save profile',
  },
  visibility: {
    title: 'Who can see your homelab',
    legend: 'Show my homelab to',
    save: 'Save who can see it',
    linkLabel: 'Your private link',
    copy: 'Copy link',
    waiting: 'Saved on this device. It will be sent later. Until then others still see the old setting.',
    unkept: 'Not sent yet, so others still see the old setting. Keep this page open until it is.',
  },
  appearance: {
    title: 'Appearance and accessibility',
    remembered: 'Changes apply at once and are remembered on this device only.',
    theme: { legend: 'Theme', options: theme },
    contrast: { legend: 'Contrast', options: contrast },
    motion: { legend: 'Motion', options: motion },
    text: { legend: 'Text size', options: text },
    spacing: { legend: 'Spacing between lines and letters', options: spacing },
    links: 'Underline links',
    shortcuts: 'Keyboard shortcuts',
    shortcutsHint: 'Turn off if single keys get in the way of your screen reader or voice control.',
  },
  notifications: {
    title: 'Notifications',
    lead: 'You’re only told straight away when it’s about you. Each box saves as you change it.',
    kinds: {
      copied: 'Someone copies an app from your homelab',
      followed: 'Someone follows you',
      'invite-used': 'Someone joins with your invite',
    } satisfies Record<NotificationKind, string>,
    roundup: 'Email me the weekly roundup',
    roundupHint: 'Everything else, once a week.',
    noEmail: 'Your account has no email address, so the roundup can only be read on this site.',
  },
  hidden: {
    title: 'Blocked and muted people',
    blocked: 'Blocked',
    muted: 'Muted',
    noneBlocked: 'You haven’t blocked anyone.',
    noneMuted: 'You haven’t muted anyone.',
    unblock: (name: string) => `Unblock ${name}`,
    unmute: (name: string) => `Unmute ${name}`,
    unblocked: (name: string) => `${name} is unblocked.`,
    unmuted: (name: string) => `${name} is unmuted.`,
    blockedAgain: (name: string) => `${name} is blocked again.`,
    mutedAgain: (name: string) => `${name} is muted again.`,
  },
  signIn: {
    title: 'Sign-in methods',
    passkeys: (count: number) =>
      count === 0
        ? 'You have no passkeys yet.'
        : `You have ${plural(count, { one: 'passkey', other: 'passkeys' })}.`,
    email: (email: string) => `Sign-in links go to ${email}.`,
    noEmail: 'There’s no email address on this account, so keep a passkey you can reach.',
    add: 'Add a passkey',
    added: 'Passkey added.',
    cancelled: 'No passkey was added, and nothing changed.',
    already: 'This device already has a passkey for your account.',
    unsupported: 'This browser can’t make passkeys.',
  },
  elsewhere: {
    lead: 'If someone else may have got into your account, you can end every session but this one.',
    action: 'Sign out everywhere else',
    /** What goes with it. The passkey this session was started with always stays. */
    also: (hasEmail: boolean) =>
      hasEmail
        ? 'This also removes your passkeys, except the one you signed in with here, if you did.'
        : 'This also removes your passkeys, except the one you signed in with here and the first one you made.',
    stay: 'Leave them signed in',
    done: 'Every other device is signed out.',
  },
  data: {
    title: 'Your data',
    lead: 'A file with your profile, homelab, saved apps, follows, blocked people and notifications.',
    export: 'Download my data',
    done: (file: string) => `Downloaded ${file}.`,
  },
  signOut: {
    title: 'Sign out',
    lead: 'This also removes your saved pages from this device.',
    action: 'Sign out',
    waiting: (count: number) =>
      `${plural(count, { one: 'change hasn’t', other: 'changes haven’t' })} been sent yet. Signing out deletes ${count === 1 ? 'it' : 'them'}.`,
    anyway: 'Sign out and delete',
    stay: 'Stay signed in',
  },
  remove: {
    unsure:
      'We got no answer, so we can’t tell whether your account was deleted. Try signing in: if no link arrives and your passkey isn’t accepted, it has gone.',
    handleKept: 'Your handle stays taken, so that nobody else can ever use your old address.',
    signInToSee: 'Sign in to see',
    title: 'Delete account',
    lead: 'This can’t be undone. It deletes:',
    goes: [
      'your homelab, its notes and what you stopped using',
      'your public page, its picture and its badge',
      'your saved apps and who you follow',
      'your passkeys and email address',
      'credit to you on other people’s homelabs',
    ],
    confirm: (handle: string) => `Type ${handle} to confirm`,
    mismatch: (handle: string) => `Type your handle, ${handle}, exactly.`,
    action: 'Delete my account',
  },
  gone: {
    title: 'Your account is deleted',
    text: 'Your homelab and everything with it has gone, from this device too.',
    clearing: 'Clearing this device',
    failedTitle: 'Some of your data is still on this device',
    deleted: 'Your account is deleted.',
    signedOut: 'You’re signed out.',
    failed: 'This browser didn’t let everything be removed. Close other tabs of this site, then try again.',
  },
} as const;
