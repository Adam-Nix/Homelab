import { fileURLToPath } from 'node:url';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

// Every page needs these. Together they compress about 5% smaller than apart,
// and visitors keep them when only the app's own code changes.
const framework = /node_modules[\\/](?:react|react-dom|react-router|scheduler|cookie|@tanstack)[\\/]/;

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
            output: { codeSplitting: { groups: [{ name: 'framework', test: framework }] } },
          },
        }),
  },
}));
