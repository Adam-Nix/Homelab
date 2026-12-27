import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}`;
// With this set, the tests run on the real service. **It empties that database**, so its name has to
// have "test" in it. Build the service for it with `npx vite build -c vite.service.config.ts --mode trial`.
const database = process.env.E2E_DATABASE_URL;
// "Full check" on GitHub runs all three engines. Locally, set BROWSERS to whichever are installed.
const engines = (process.env.BROWSERS ?? 'chromium').split(',');
const all = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

export default defineConfig({
  testDir: 'tests/e2e',
  // The first three start a practice server of their own, so here they would only be run twice. The
  // last opens a second address, and the real service takes changes from one alone.
  testIgnore: database ? /(hidden|offline|pwa|plain-http)\.spec\.ts$/ : [],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Firefox takes twice as long as the others on GitHub's machines.
  timeout: process.env.CI ? 60_000 : 30_000,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  // A picture of every page a failed test had open. The written report covers only the first.
  use: { baseURL, locale: 'en-IE', timezoneId: 'Europe/Dublin', screenshot: 'only-on-failure' },
  projects: Object.entries(all)
    .filter(([name]) => engines.includes(name))
    .map(([name, use]) => ({ name, use })),
  webServer: [
    ...(database
      ? [
          {
            command: 'node build/service-trial/index.js',
            url: `http://localhost:${port + 1}/healthz`,
            reuseExistingServer: false,
            env: { PORT: String(port + 1), SITE_ORIGIN: baseURL, DATABASE_URL: database },
          },
        ]
      : []),
    {
      command: 'node server/index.ts',
      url: `${baseURL}/healthz`,
      reuseExistingServer: !process.env.CI && !database,
      env: {
        PORT: String(port),
        ...(database
          ? { API_MODE: 'real', API_ORIGIN: `http://localhost:${port + 1}` }
          : { API_MODE: 'mock', MOCK_DELAY: '0' }),
      },
    },
  ],
});
