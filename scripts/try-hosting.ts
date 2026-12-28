/**
 * Starts `deploy/truenas-app.yaml` as it is given to people, with an image built from this folder:
 * the site, the service and the database together. Somebody joins with a link made by hand, and
 * their rack has to survive a restart of everything and a move to a new database.
 *
 * Needs Docker. Run `docker build --tag homelab-trial .` first.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const site = 'http://localhost:30300';
const folder = mkdtempSync(path.join(tmpdir(), 'homelab-trial-'));
const file = path.join(folder, 'app.yaml');

const docker = (args: string[], input?: string) =>
  execFileSync('docker', ['compose', '--project-name', 'homelab-trial', '--file', file, ...args], {
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'inherit'],
  });

/** Writes the file with this folder for the database, changing only what the guide says to change. */
function useFolder(name: string) {
  const data = path.join(folder, name);
  mkdirSync(data);
  // As strict as a dataset made on TrueNAS, which nobody but root can write to.
  chmodSync(data, 0o755);
  const changes: [string, string][] = [
    ['ghcr.io/adam-nix/homelab:latest', 'homelab-trial'],
    ['pull_policy: always', 'pull_policy: never'],
    ['http://192.168.1.20:30300', site],
    ['CHANGE-ME', 'Trial0password'],
    ['/mnt/tank/homelab-db', data],
  ];
  let text = readFileSync(path.join(import.meta.dirname, '../deploy/truenas-app.yaml'), 'utf8');
  for (const [from, to] of changes) {
    if (!text.includes(from)) throw new Error(`The file no longer says ${from}.`);
    text = text.replaceAll(from, to);
  }
  writeFileSync(file, text);
}

async function start() {
  docker(['up', '--detach', '--wait', '--wait-timeout', '120']);
  // The first try after a restart can go out on a connection from before it.
  for (let tries = 1; tries <= 20; tries += 1) {
    if (
      await fetch(`${site}/healthz`).then(
        (reply) => reply.ok,
        () => false,
      )
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The site did not answer.');
}

let cookie = '';
let csrf = '';

async function ask(method: string, address: string, body?: unknown, more: Record<string, string> = {}) {
  const response = await fetch(`${site}/v1${address}`, {
    method,
    headers: {
      Cookie: cookie,
      'X-CSRF-Token': csrf,
      'Content-Type': 'application/json',
      Origin: site,
      ...more,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${address} answered ${response.status}: ${text}`);
  const [set] = response.headers.getSetCookie();
  if (set) cookie = set.split(';')[0] ?? '';
  return { data: JSON.parse(text) as Record<string, unknown>, etag: response.headers.get('ETag') ?? '' };
}

async function checkRack(when: string) {
  const { data } = await ask('GET', '/racks/trial');
  if (!JSON.stringify(data).includes('Kept through a restart.'))
    throw new Error(`The homelab was lost ${when}.`);
  const { data: session } = await ask('GET', '/session');
  if (!JSON.stringify(session).includes('"trial"')) throw new Error(`The person was signed out ${when}.`);
  const page = await (await fetch(`${site}/@trial`)).text();
  if (!page.includes('Jellyfin')) throw new Error(`The page did not show the homelab ${when}.`);
  console.log(`The homelab is there ${when}.`);
}

try {
  useFolder('first');
  await start();
  const email = 'trial@example.com';
  const { data: asked } = await ask('POST', '/auth/email-links', {
    email,
    signUp: { handle: 'trial', displayName: 'Trial' },
  });
  if (asked.mailed !== false) throw new Error('Nothing can send e-mail here, and the service says it did.');
  const words = docker(['exec', '-T', 'service', 'node', 'build/service/admin.js', 'link', email]);
  const token = /token=([\w-]+)/.exec(words)?.[1];
  if (!token) throw new Error('The command made no link.');
  const { data: joined } = await ask('POST', '/auth/email-links/use', { token });
  csrf = (joined.session as { csrfToken: string }).csrfToken;
  const { etag } = await ask('GET', '/me/rack');
  await ask(
    'POST',
    '/me/rack/items',
    { appId: 'app_jellyfin', note: 'Kept through a restart.' },
    { 'If-Match': etag, 'Idempotency-Key': 'trial' },
  );
  await checkRack('at first');

  docker(['restart']);
  await start();
  await checkRack('after a restart');

  // The two commands the guide gives for a backup.
  const backup = docker(['exec', '-T', 'db', 'pg_dump', '-U', 'homelab', 'homelab']);
  docker(['down']);
  useFolder('second');
  docker(['up', '--detach', '--wait', 'db']);
  docker(
    ['exec', '-T', 'db', 'psql', '-U', 'homelab', '--quiet', '-v', 'ON_ERROR_STOP=1', 'homelab'],
    backup,
  );
  await start();
  await checkRack('in a new database made from a backup');
} catch (error) {
  console.error(error);
  console.error(docker(['logs', '--no-color', '--tail', '60']));
  process.exitCode = 1;
} finally {
  // The database folders belong to another user by now, and the system clears its temporary folder.
  docker(['down', '--volumes']);
}
