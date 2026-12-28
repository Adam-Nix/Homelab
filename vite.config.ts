import { fileURLToPath } from 'node:url';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

// Every page needs these. Together they compress about 5% smaller than apart,
// and visitors keep them when only the app's own code changes.
const framework = /node_modules[\\/](?:react|react-dom|react-router|scheduler|cookie|@tanstack)[\\/]/;

// Our own parts of every page, together for the same reason. Never list what a page
// loads only when it is needed, such as the contract, or every visitor pays for it.
const shell = [
  'root.',
  'app/',
  'design/',
  ...[
    'Button',
    'Icon',
    'Notice',
    'SavedCopy',
    'Skeleton',
    'Time',
    'Toasts',
    'hydration',
    'lazy-part',
    'open-dialogs',
  ].map((name) => `components/${name}.`),
  ...['browser-client', 'errors', 'queries'].map((name) => `api/${name}.`),
  ...['channel', 'cleared', 'marks', 'reload', 'use-account-guard'].map((name) => `offline/${name}.`),
  ...[
    'PwaRoot',
    'SavedPageNotice',
    'UpdateNotice',
    'install-store',
    'notice-messages',
    'registration',
    'typing',
  ].map((name) => `features/pwa/${name}.`),
];
const inShell = (id: string) => {
  const [, path] = id.replaceAll('\\', '/').split('/src/');
  return path !== undefined && shell.some((start) => path.startsWith(start));
};

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [reactRouter()],
  resolve: { alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) } },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
  server: { port: 5173, strictPort: true },
  build: {
    assetsInlineLimit: 0,
    ...(isSsrBuild
      ? {}
      : {
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  { name: 'framework', test: framework, priority: 2 },
                  { name: 'shell', test: inShell, priority: 1 },
                ],
              },
            },
          },
        }),
  },
}));
