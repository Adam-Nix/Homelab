import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Builds the service into `build/service`. `--mode trial` builds the one with sample people instead. */
export default defineConfig(({ mode }) => {
  const input: Record<string, string> =
    mode === 'trial'
      ? { index: file('./service/testing/trial.ts') }
      : { index: file('./service/index.ts'), admin: file('./service/admin-command.ts') };
  return {
    resolve: { alias: { '~': file('./src') } },
    publicDir: false,
    build: {
      ssr: true,
      target: 'node22',
      outDir: mode === 'trial' ? 'build/service-trial' : 'build/service',
      rolldownOptions: { input },
    },
  };
});
