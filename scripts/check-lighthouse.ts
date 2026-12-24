/** Runs Lighthouse against the built site. Written in Node so that it works the same on Windows. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

/** Playwright's own Chromium, if it is installed. Otherwise Lighthouse looks for Chrome itself. */
const browser = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium', chromium.executablePath()].find(
  (path) => path && existsSync(path),
);

const lhci = fileURLToPath(new URL('../node_modules/@lhci/cli/src/cli.js', import.meta.url));
const { status } = spawnSync(process.execPath, [lhci, 'autorun'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: '4173',
    API_MODE: 'mock',
    MOCK_DELAY: '0',
    ...(browser ? { CHROME_PATH: browser } : {}),
  },
});
process.exitCode = status ?? 1;
