/** Apart from the privacy check’s words, which the sign-up page carries. */
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const messages = {
  caution: {
    'password-manager':
      'Your homelab is public, so anyone can see that you run a password manager. Some people prefer not to say so.',
    'remote-access':
      'Your homelab is public, so anyone can see how you reach your server from outside. Some people prefer not to say so.',
  },
  /** Put before the warning, to say which apps it is about. */
  named: (apps: string[]) => `${list.format(apps)}:`,
  makeRack: 'Make my homelab',
  /** Kept on one line, so that it does not break at its hyphen. */
  linkOnly: 'link-only',
  nowLinkOnly: 'Your homelab is now only for people with your private link.',
  /** Until the service has the change. */
  stillPublic: 'Not sent yet. Your homelab stays public until it is.',
  notSent: 'Not sent yet. Others still see the old setting until it is.',
  keepOpen: 'Keep this page open until then.',
  signInToSend: 'Your changes are waiting on this device until you sign in again.',
} as const;
