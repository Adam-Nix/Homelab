import { signInMessages } from './sign-in-messages';

/** Apart from the other wording, which the sign-up page downloads too. */
const reasons = new Map([
  ['follow', 'Sign in to follow. Use the passkey on this device, or have a link sent to you.'],
  ['compare', 'Sign in to compare that homelab with yours. Use a passkey, or have a link sent to you.'],
]);

export const signInLead = (why: string | null) => reasons.get(why ?? '') ?? signInMessages.lead;
