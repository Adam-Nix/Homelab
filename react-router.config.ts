import type { Config } from '@react-router/dev/config';

export default {
  appDirectory: 'src',
  ssr: true,
  // Offline navigation needs to know every route without asking the server.
  routeDiscovery: { mode: 'initial' },
} satisfies Config;
