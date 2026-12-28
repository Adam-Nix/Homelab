import { appConfig } from '~/app.config';
import { apps } from '~/messages/plural';

export const messages = {
  brand: appConfig.name,
  count: apps,
  empty: 'Nothing in the homelab yet',
  more: (count: number) => `and ${count} more`,
  badge: {
    label: appConfig.name.toLowerCase(),
    title: (name: string, count: number) => `${name} runs ${apps(count)}`,
    description: `A badge from ${appConfig.name}, showing how many apps are in this homelab.`,
  },
} as const;
