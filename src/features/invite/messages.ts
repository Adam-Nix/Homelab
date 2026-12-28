import { appConfig } from '~/app.config';
import { plural } from '~/messages/plural';
import { finishNames } from '~/messages/vocabulary';

export const messages = {
  title: 'Invite someone',
  lead: 'Send your link to someone who runs things at home.',
  get: `When someone joins with your link, you both get the ${finishNames.blueprint} and ${finishNames.oxide} homelab finishes.`,
  unlocked: 'You have both finishes now. Pick one when you edit your homelab.',
  locked: 'Not yours yet.',
  finishes: 'The two finishes',
  blueprint: finishNames.blueprint,
  oxide: finishNames.oxide,
  yours: 'Your link',
  how: 'They open it and sign up. There’s nothing to type in.',
  link: 'Link',
  copyLink: 'Copy link',
  share: 'Share with an app',
  shareTitle: `Join me on ${appConfig.name}`,
  joinedTitle: 'Who has joined',
  joined: (count: number) =>
    count === 0
      ? 'Nobody has joined with your link yet.'
      : `${plural(count, { one: 'person has', other: 'people have' })} joined with your link.`,
  rackLine: 'Your contacts stay with you. We never ask for them.',
  join: {
    title: (name: string) => `${name} invited you to ${appConfig.name}`,
    plainTitle: `Join ${appConfig.name}`,
    what: `${appConfig.name} is where people show what they run on their home servers, and what they gave up on. You type in what you want to show. It never connects to your server.`,
    get: (name: string) =>
      `Sign up with this invite and you and ${name} both get two extra homelab finishes: ${finishNames.blueprint} and ${finishNames.oxide}.`,
    start: 'Make your homelab',
    see: (name: string) => `See what ${name} runs`,
    invalidTitle: 'This invite link doesn’t work',
    invalid: 'It may be mistyped or no longer in use. You can still sign up without it.',
    failedTitle: 'We couldn’t check this invite',
    orWithout: 'You can also sign up without it.',
    without: 'Sign up without an invite',
    loading: 'Checking the invite',
    signIn: 'I already have an account',
  },
} as const;
