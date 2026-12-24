/** Apart from the privacy check’s words, which the sign-up page carries. */
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const messages = {
  caution: {
    'password-manager':
      'Your rack is public, so anyone can see that you run a password manager. Some people prefer not to say so.',
    'remote-access':
      'Your rack is public, so anyone can see how you reach your server from outside. Some people prefer not to say so.',
  },
  /** Put before the warning, to say which apps it is about. */
  named: (apps: string[]) => `${list.format(apps)}:`,
  linkOnly: 'Make my rack link-only',
  nowLinkOnly: 'Your rack is now only for people with your private link.',
} as const;
