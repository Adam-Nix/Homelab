/** The email-link page’s words, apart so that a first visit to sign-up does not carry them. */
import { plural } from '~/messages/plural';

const waiting = (count: number) =>
  `${plural(count, { one: 'change is', other: 'changes are' })} waiting on this device.`;
const them = (count: number) => (count === 1 ? 'it' : 'them');

export const linkMessages = {
  title: 'Finish signing in',
  lead: 'Press the button to use your sign-in link. It works once.',
  opens: (handle: string, isNew: boolean) =>
    isNew ? `This makes a new account, @${handle}.` : `This signs you in as @${handle}.`,
  lookAgain: 'Try again',
  notYours: 'If that isn’t you, close this page: somebody else asked for this link.',
  finish: 'Finish signing in',
  missingTitle: 'This link is missing its code',
  missingText: 'Open the whole link from your email, or ask for a new one.',
  usedTitle: 'This link has been used or has run out',
  newLink: 'Get a new link',
  signedIn: (name: string) => `You’re signed in as ${name}. Using this link signs you out of that account.`,
  stay: (name: string) => `Stay signed in as ${name}`,
  finishAndDelete: (count: number) =>
    `Sign in, even if it deletes ${plural(count, { one: 'unsent change', other: 'unsent changes' })}`,
  /** Also said on the sign-in page, before a passkey is picked. */
  waiting: (count: number) =>
    `${waiting(count)} Signing in to a different account deletes ${them(count)}. Your own account keeps ${them(count)}.`,
  /** The sign-up page’s version: a new account is never the same one. */
  waitingNewAccount: (count: number) =>
    `${waiting(count)} A new account is a different account, so making one deletes ${them(count)}. To keep ${them(count)}, sign in to your own account instead.`,
};
