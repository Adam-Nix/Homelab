/**
 * The real service with the sample people in it and no e-mail, so that the site's own browser tests
 * can run against it. **It empties the database it is given** and hands out sign-in links to anyone
 * who asks, so it is built apart and never released.
 */
import { readConfig } from '../config';
import { serve } from '../http';
import { Limiter } from '../limits';
import { type OperationId, endpoints } from '~/api/contract/endpoints';
import { forcedResponse } from '~/mock/behaviour';
import { createPool, prepare, whenReady } from '../start';
import { createOutbox } from './outbox';
import { empty, loadSample } from './sample';

const config = readConfig(process.env);
const pool = createPool(config.databaseUrl);
await whenReady(pool);
const { rows } = await pool.query<{ name: string }>('select current_database() as name');
const name = rows[0]?.name ?? '';
if (!name.includes('test')) {
  throw new Error(`This empties the database, so its name has to have "test" in it. This one is ${name}.`);
}
const { mailer, linkFor } = createOutbox();
// Every test comes from one address, so what is counted by address is not counted here.
const limiter = new Limiter([
  'visitorReads',
  'handleChecks',
  'signIns',
  'linksFromVisitor',
  'linksToAddress',
  'signUpLinks',
  'changes',
  'joins',
  'memberReads',
]);
const { answer } = await prepare(pool, config, { mailer, limiter });
await empty(pool);
await loadSample(pool);

/** Faults the browser tests ask for with the `mock_force` cookie, as the sample service has them. */
function faultFor(request: Request, pathname: string) {
  const [operation] =
    Object.entries(endpoints).find(
      ([, one]) =>
        one.method === request.method &&
        new RegExp(`^/v1${one.path.replace(/:\w+/g, '[^/]+')}$`).test(pathname),
    ) ?? [];
  return operation ? forcedResponse(request, operation as OperationId) : null;
}

serve(
  async (request) => {
    const url = new URL(request.url);
    if (url.pathname !== '/v1/mock/outbox') return (await faultFor(request, url.pathname)) ?? answer(request);
    const link = linkFor(url.searchParams.get('email') ?? '');
    return Response.json({ link }, { headers: { 'Cache-Control': 'no-store' } });
  },
  () => Promise.resolve(true),
  config.port,
).on('listening', () => console.log('Ready'));
