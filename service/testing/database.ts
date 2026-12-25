import pg from 'pg';
import { ORIGIN } from '~/mock/test-browser';
import type { TestedService } from '../../tests/service/cases';
import { type Limit, Limiter, limits } from '../limits';
import { createPool, prepare } from '../start';
import { createOutbox } from './outbox';
import { empty, loadSample } from './sample';

/** Makes a database for one test file and the service on top of it. */
export async function startService() {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) throw new Error('Set TEST_DATABASE_URL, such as postgres://postgres:postgres@localhost:5432');
  const name = `homelab_test_${crypto.randomUUID().slice(0, 8)}`;
  const admin = new pg.Client({ connectionString: server });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(server);
  url.pathname = `/${name}`;
  const pool = createPool(url.href);

  const outbox = createOutbox();
  const pushed: { personId: string; kind: string }[] = [];
  let limiter = new Limiter();
  const { services, answer } = await prepare(
    pool,
    { origins: [ORIGIN], mail: null },
    {
      mailer: outbox.mailer,
      limiter: {
        attempt: (limit, who) => limiter.attempt(limit, who),
        sweep: () => limiter.sweep(),
      },
      push: {
        publicKey: 'test-key',
        tell: (personId, kind) => {
          pushed.push({ personId, kind });
          return Promise.resolve();
        },
      },
    },
  );
  const run = (text: string, values: unknown[] = []) => pool.query<Record<string, unknown>>(text, values);
  const list = async (text: string, values: unknown[] = []) =>
    (await run(text, values)).rows.map((row) => String(Object.values(row)[0]));
  const byHandle = '(select id from people where handle = $1)';

  const service: TestedService = {
    answer,
    linkFor: (email) => Promise.resolve(outbox.linkFor(email)),
    linksPerAddress: limits.linksToAddress[0],
    publicHandles: () => list(`select handle from people where visibility = 'public'`),
    emptyRack: async (handle) => {
      await run(`delete from rack_items where person_id = ${byHandle}`, [handle]);
    },
    hideRack: async (handle) => {
      await run('update people set hidden_at = now() where handle = $1', [handle]);
    },
    followsOf: (handle) =>
      list(
        `select p.handle from follows_people f join people p on p.id = f.followed where f.follower = ${byHandle}`,
        [handle],
      ),
    reportsAbout: async (handle) =>
      (await list(`select id from reports where about = ${byHandle}`, [handle])).length,
    hasApp: async (id) => (await list('select id from apps where id = $1', [id])).length > 0,
  };

  return {
    service,
    services,
    pool,
    run,
    list,
    outbox,
    pushed,
    /** The sample people and nothing else. Limits that would get in the way can be left out. */
    reset: async (ignored: Limit[] = []) => {
      limiter = new Limiter(ignored);
      outbox.messages.length = 0;
      pushed.length = 0;
      await empty(pool);
      await loadSample(pool);
    },
    stop: async () => {
      await pool.end();
      await admin.query(`drop database ${name}`);
      await admin.end();
    },
  };
}
