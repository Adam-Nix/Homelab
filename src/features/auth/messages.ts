import { appConfig } from '~/app.config';
import { plural } from '~/messages/plural';

export const messages = {
  signIn: {
    title: 'Sign in',
    lead: 'Use the passkey on this device, or have a sign-in link sent to you.',
    passkey: 'Sign in with a passkey',
    cancelled: 'Nothing happened. You can try the passkey again or use email.',
    or: 'Or get a link by email',
    email: 'Email address',
    send: 'Email me a sign-in link',
    newHere: 'New here?',
    create: 'Make your rack',
    aside: 'No passwords to remember and no puzzles to solve.',
  },
  signUp: {
    title: 'Make your rack',
    lead: `Two details, then a passkey or an email link. That’s all ${appConfig.name} asks for.`,
    invited: 'You’re signing up with an invite. You’ll both get the blueprint and oxide rack finishes.',
    name: 'Display name',
    nameHint: 'Shown on your rack. It doesn’t need to be your real name.',
    handle: 'Handle',
    handleHint: (origin: string) =>
      `Your public address: ${origin.replace(/^https?:\/\//, '')}/@handle. Anyone can see it, and it needn’t be a real name.`,
    checking: 'Checking the handle…',
    free: (handle: string) => `@${handle} is free.`,
    notChecked: 'We couldn’t check that handle just now. You can still carry on.',
    passkeyTitle: 'With a passkey',
    passkeyText:
      'Your device makes it, and you confirm it’s you the way you do on the device: a fingerprint, your face or a PIN.',
    passkey: 'Sign up with a passkey',
    noPasskey: 'This browser can’t make passkeys, so use an email link.',
    cancelled: 'No passkey was made, and nothing happened. Try again or use email.',
    already: 'This device already has a passkey for this site. Sign in with it instead.',
    emailTitle: 'Or sign up by email',
    email: 'Email address',
    emailHint: 'Only used to sign you in and to send what you ask for.',
    send: 'Email me a link',
    haveAccount: 'Already have an account?',
    signIn: 'Sign in',
    errors: {
      name: 'Enter a display name of 2 to 40 characters.',
      handle:
        'Choose a handle of 2 to 30 small letters, numbers or hyphens, not starting or ending with one.',
      taken: 'Someone already has that handle. Choose another.',
      email: 'Enter an email address, like name@example.com.',
    },
  },
  sent: {
    title: 'Check your email',
    to: 'If that address can be used here, a link is on its way to',
    lasts: 'The link works once, until',
    again: 'Send it again',
    wait: 'You can send another after half a minute.',
    resent: 'Sent again. Only the newest link works.',
    change: 'Use a different address',
  },
  link: {
    title: 'Finish signing in',
    lead: 'Press the button to use your sign-in link. It works once.',
    finish: 'Finish signing in',
    missingTitle: 'This link is missing its code',
    missingText: 'Open the whole link from your email, or ask for a new one.',
    usedTitle: 'This link has been used or has run out',
    newLink: 'Get a new link',
    signedIn: (name: string) => `You’re signed in as ${name}. Using this link signs you out of that account.`,
    finishAndDelete: (count: number) =>
      `Sign in, even if it deletes ${plural(count, { one: 'unsent change', other: 'unsent changes' })}`,
    waiting: (count: number) => {
      const them = count === 1 ? 'it' : 'them';
      return `${plural(count, { one: 'change is', other: 'changes are' })} waiting on this device. Signing in to a different account deletes ${them}. Your own account keeps ${them}.`;
    },
    stay: (name: string) => `Stay signed in as ${name}`,
  },
  practice: {
    title: 'Practice mode: no email is really sent',
    open: 'Open the sign-in link',
    none: 'No account uses that address, so no link was made. Try a sample person or make a rack.',
    people: 'Or sign in as a sample person',
    as: (name: string) => `Sign in as ${name}`,
  },
  already: {
    title: (name: string) => `You’re signed in as ${name}`,
    text: 'Sign out in Settings to use another account.',
    onward: 'Carry on',
    settings: 'Settings',
  },
  needsScript: 'Signing in needs JavaScript. It is off, or this page has not finished loading.',
} as const;

export const samplePeople = [
  { handle: 'ada', name: 'Ada' },
  { handle: 'mara', name: 'Mara' },
  { handle: 'rowan', name: 'Rowan, the moderator' },
] as const;
