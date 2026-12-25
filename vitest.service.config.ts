import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Tests of the service against a real PostgreSQL. `TEST_DATABASE_URL` names a server and a user who
 * may make databases. Each file gets its own, which is removed again.
 */
export default defineConfig({
  resolve: { alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    globals: true,
    environment: 'node',
    include: ['service/**/*.test.ts'],
    env: { TZ: 'UTC' },
    testTimeout: 15_000,
    // The service writes a line for every request.
    silent: 'passed-only',
  },
});
