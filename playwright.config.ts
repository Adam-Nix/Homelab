import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}`;
// CI runs all three engines. Locally, set BROWSERS to whichever are installed.
const engines = (process.env.BROWSERS ?? 'chromium').split(',');
const all = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Firefox takes twice as long as the others on GitHub's machines.
  timeout: process.env.CI ? 60_000 : 30_000,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL, locale: 'en-IE', timezoneId: 'Europe/Dublin' },
  projects: Object.entries(all)
    .filter(([name]) => engines.includes(name))
    .map(([name, use]) => ({ name, use })),
  webServer: {
    command: 'node server/index.ts',
    url: `${baseURL}/healthz`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(port), API_MODE: 'mock', MOCK_DELAY: '0' },
  },
});
