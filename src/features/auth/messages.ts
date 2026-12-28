import { appConfig } from '~/app.config';

export const messages = {
  signUp: {
    title: 'Make your homelab',
    lead: `Two details, then a passkey or an email link. That’s all ${appConfig.name} asks for.`,
    invited:
      'You’re signing up with an invite. You’ll both get the Blueprint and Oxide red homelab finishes.',
    name: 'Display name',
    nameHint: 'Shown on your homelab. It doesn’t need to be your real name.',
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
    notMailed: {
      title: 'Ask for your link',
      to: 'This site can’t send email, so nothing was sent. Ask whoever runs it to make a link for',
      lasts: 'They can do that until',
    },
  },
  already: {
    title: (name: string) => `You’re signed in as ${name}`,
    text: 'Sign out in Settings to use another account.',
    onward: 'Carry on',
    settings: 'Settings',
  },
  /** Where the changes waiting on this device could not be counted. */
  maybeWaiting:
    'Changes may be waiting on this device. Signing in to a different account, or making a new one, deletes them.',
  needsScript: 'Signing in needs JavaScript. It is off, or this page has not finished loading.',
} as const;
