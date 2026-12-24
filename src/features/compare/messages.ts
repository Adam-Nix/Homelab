import { possessive } from '../rack/messages';
import { apps } from '~/messages/plural';

export const messages = {
  title: (a: string, b: string) => `${a} and ${b}`,
  metaTitle: (a: string, b: string) => `${a} and ${b} compared`,
  metaDescription: (a: string, b: string, shared: number) =>
    `${apps(shared)} in common between ${possessive(a)} rack and ${possessive(b)}.`,
  summary: (shared: number) => (shared === 0 ? 'No apps in common yet.' : `${apps(shared)} in common.`),
  appCount: apps,
  shared: 'In common',
  noShared: 'These two racks don’t share an app yet.',
  only: (name: string) => `Only ${name}`,
  onlyYou: 'Only you',
  noneOnly: (name: string, other: string) => `${name} runs nothing that ${other} doesn’t.`,
  noneOnlyThanYou: (name: string) => `${name} runs nothing that you don’t.`,
  noneOnlyYou: (other: string) => `You run nothing that ${other} doesn’t.`,
  suggestions: 'Worth a try',
  forName: (to: string, from: string) => `For ${to}, from ${possessive(from)} rack`,
  forYou: (from: string) => `For you, from ${possessive(from)} rack`,
  noSuggestions: 'Nothing to suggest from this side.',
  self: {
    title: 'That’s the same rack twice',
    body: (handle: string) =>
      `@${handle} has everything in common with @${handle}. Choose a different rack for one side.`,
    see: 'See this rack',
    metaTitle: 'Compare racks',
  },
  change: {
    title: 'Compare other racks',
    first: 'First handle',
    second: 'Second handle',
    submit: 'Compare',
    invalid: 'Use 2 to 30 letters, numbers or hyphens.',
  },
  missing: {
    title: 'There’s nothing to compare here',
    body: 'One of these racks isn’t here or isn’t public. Check the handles and try again.',
  },
} as const;
