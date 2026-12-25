import pg from 'pg';
import { createMailer } from './mail';
import { migrate } from './migrate';
import { createPush } from './push';
import { type Services, createAnswer } from './router';
import { routes } from './routes';
import { Limiter } from './limits';
import type { Config } from './config';

export function createPool(databaseUrl: string): pg.Pool {
  const pool = new pg.Pool({
    ...(databaseUrl ? { connectionString: databaseUrl } : {}),
    max: 10,
    connectionTimeoutMillis: 10_000,
    // Nothing here takes this long unless something is wrong.
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 30_000,
  });
  // An idle connection that breaks, as when the database restarts, is simply replaced.
  pool.on('error', (error) => console.warn('A database connection was lost:', error.message));
  // One that breaks while it is in use fails the request it was doing. Without this it would end the
  // whole service as well.
  pool.on('connect', (client) => client.on('error', () => undefined));
  return pool;
}

/** Waits for a database that is still starting, as after a power cut, for about a minute. */
export async function whenReady(pool: pg.Pool, tries = 30): Promise<void> {
  for (let left = tries; ; left -= 1) {
    try {
      await pool.query('select 1');
      return;
    } catch (error) {
      if (left === 0) throw error;
      if (left === tries) console.warn('Waiting for the database…');
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

/** Everything ready to answer, over a database that is up to date. */
export async function prepare(
  pool: pg.Pool,
  { origins, mail }: Pick<Config, 'origins' | 'mail'>,
  replaced: Partial<Services> = {},
) {
  await migrate(pool);
  const [site = ''] = origins;
  const services: Services = {
    pool,
    origins,
    limiter: new Limiter(),
    mailer: createMailer(mail),
    push: await createPush(pool, site),
    ...replaced,
  };
  return { services, site, answer: createAnswer(services, routes) };
}
