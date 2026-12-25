/** The service behind the site: it answers `/v1` and keeps everything in PostgreSQL. */
import { readConfig } from './config';
import { serve } from './http';
import { runJobs } from './jobs';
import { describe } from './router';
import { createPool, prepare, whenReady } from './start';

async function main() {
  const config = readConfig(process.env);
  const pool = createPool(config.databaseUrl);
  await whenReady(pool);
  const { services, site, answer } = await prepare(pool, config);
  if (!services.mailer.ready) {
    console.warn('No SMTP_URL is set, so sign-in links are not e-mailed. `admin link` makes one by hand.');
  }

  let working: Promise<void> | null = null;
  const work = () => {
    working ??= runJobs({ ...services, site })
      .catch((error: unknown) => console.error('A regular job failed:', describe(error)))
      .finally(() => (working = null));
  };
  work();
  const timer = setInterval(work, 60_000);

  const healthy = () =>
    pool.query('select 1').then(
      () => true,
      () => false,
    );
  const server = serve(answer, healthy, config.port);
  server.on('listening', () =>
    console.log(`Answering on port ${config.port} for ${config.origins.join(', ')}`),
  );

  const stop = () => {
    clearInterval(timer);
    server.close(() => {
      void Promise.resolve(working)
        .then(() => pool.end())
        .then(() => process.exit(0));
    });
    server.closeIdleConnections();
    // Open connections should not hold up a restart for long.
    setTimeout(() => process.exit(0), 8000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error: unknown) => {
  console.error('The service did not start.', error instanceof Error ? error.message : error);
  process.exit(1);
});
