import type { Finding } from '~/privacy/guard';

const kinds: Record<Finding['kind'], string> = {
  'ip-address': 'a network address',
  domain: 'a domain or hostname',
  email: 'an email address',
  port: 'a port number',
  token: 'a key',
  password: 'a password',
};

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const messages = {
  /** "a network address and a port number" */
  what: (found: Finding['kind'][]) => list.format([...new Set(found.map((kind) => kinds[kind]))]),
  hint: (what: string) => `This looks like it has ${what} in it. Other people could see it.`,
  held: (what: string) =>
    `Not saved yet. This looks like it has ${what} in it. Take it out, or save it anyway.`,
  blocked: 'This looks like it has a key or a password in it, so it can’t be saved. Take it out.',
  serverHeld: 'Not saved yet. This may give away something private. Take it out, or save it anyway.',
  saveAnyway: 'Save anyway',
  caution: {
    'password-manager':
      'Your rack is public, so anyone can see you run a password manager. That tells an attacker what to look for.',
    'remote-access':
      'Your rack is public, so anyone can see how you reach your server from outside. That tells an attacker what to look for.',
  },
  linkOnly: 'Make my rack link-only',
  nowLinkOnly: 'Your rack is now only for people with your private link.',
} as const;
