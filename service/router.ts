import type { Pool } from 'pg';
import type * as z from 'zod/mini';
import {
  type Endpoint,
  type Endpoints,
  type OperationId,
  type Output,
  endpoints,
} from '~/api/contract/endpoints';
import {
  badRequest,
  invalid,
  matchRequired,
  notAllowed,
  notFound,
  rackChanged,
  ServiceProblem,
  signInRequired,
  taken,
  unavailable,
  wrongMethod,
} from '~/rules/problems';
import { type Db, errorCode, first, transaction } from './db';
import type { Limits } from './limits';
import type { Mailer } from './mail';
import { type Person, etagOf } from './people';
import type { Push } from './push';
import { type Viewer, checkSameOrigin, hashOf, siteFor, viewerOf, visitorAddress } from './session';

export type Access = 'visitor' | 'member' | 'moderator';

/** What every handler can use besides the request. */
export interface Services {
  pool: Pool;
  origins: string[];
  limiter: Limits;
  mailer: Mailer;
  push: Push;
}

type Parsed<K extends OperationId, P extends 'params' | 'query' | 'body'> =
  Endpoints[K] extends Record<P, infer S extends z.ZodMiniType> ? z.output<S> : undefined;

export interface Context<K extends OperationId, A extends Access> extends Services {
  db: Db;
  request: Request;
  params: Parsed<K, 'params'>;
  query: Parsed<K, 'query'>;
  body: Parsed<K, 'body'>;
  /** The signed-in person. Never null where the route asks for one. */
  me: A extends 'visitor' ? Person | null : Person;
  csrf: string;
  now: Date;
  /** Which of the site's addresses the visitor is using. */
  site: string;
  /** The visitor's network address, only for counting attempts. */
  address: string;
  /** Sets a header on the reply. */
  header: (name: string, value: string) => void;
  status: (status: number) => void;
  /** Something to do once the change is safely stored. Nobody waits for it. */
  after: (work: () => Promise<void>) => void;
}

/** What helpers need to write something down. */
export type Change = Pick<Context<OperationId, 'member'>, 'db' | 'now' | 'after' | 'push'>;

export interface Route {
  operation: OperationId;
  access: Access;
  answer: (context: Context<OperationId, Access>) => Promise<unknown>;
}

/** Ties a handler to its operation, so that its input and its reply have the contract's types. */
export const on = <K extends OperationId, A extends Access>(
  operation: K,
  access: A,
  answer: (context: Context<K, A>) => Promise<Output<K>>,
): Route => ({
  operation,
  access,
  // `answerRequest` below fills the context from this same operation and access.
  answer: answer,
});

const paths = (Object.entries(endpoints) as [OperationId, Endpoint][]).map(([operation, endpoint]) => ({
  operation,
  endpoint,
  pattern: new RegExp(`^/v1${endpoint.path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
}));

interface Match {
  operation: OperationId;
  endpoint: Endpoint;
  params: Record<string, string>;
}

function matchPath(method: string, pathname: string): Match {
  const matching = paths.filter((path) => path.pattern.test(pathname));
  if (matching.length === 0) throw notFound();
  const found = matching.find((path) => path.endpoint.method === method);
  if (!found) throw wrongMethod();
  const written = Object.entries(found.pattern.exec(pathname)?.groups ?? {});
  try {
    const params = Object.fromEntries(written.map(([name, value]) => [name, decodeURIComponent(value)]));
    return { operation: found.operation, endpoint: found.endpoint, params };
  } catch {
    throw notFound();
  }
}

const allowedMethods = (pathname: string) =>
  paths.filter((path) => path.pattern.test(pathname)).map((path) => path.endpoint.method);

function parse(
  schema: z.ZodMiniType,
  value: unknown,
  refuse: (errors: [string, string][]) => ServiceProblem,
) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw refuse(
    result.error.issues.map((issue) => [
      issue.path.join('.'),
      issue.message === 'Invalid input' ? 'Please check this.' : issue.message,
    ]),
  );
}

/** PostgreSQL cannot store this character, and nobody types it. */
const hasNull = (value: unknown): boolean =>
  typeof value === 'string'
    ? value.includes('\0')
    : typeof value === 'object' && value !== null && Object.values(value).some(hasNull);

function readInput({ endpoint, params }: Match, url: URL, text: string) {
  let body: unknown;
  if (endpoint.body) {
    try {
      body = JSON.parse(text);
    } catch {
      throw badRequest('body', 'This is not JSON.');
    }
  }
  const search = [...url.searchParams].filter(([, value]) => value !== '');
  const input = {
    // A badly formed handle or id is simply something that does not exist.
    params: endpoint.params ? parse(endpoint.params, params, () => notFound()) : undefined,
    query: endpoint.query
      ? parse(endpoint.query, Object.fromEntries(search), ([wrong]) =>
          badRequest(wrong?.[0] ?? 'query', wrong?.[1] ?? 'Please check this.'),
        )
      : undefined,
    body: endpoint.body
      ? parse(endpoint.body, body, (errors) =>
          invalid(errors.map(([field, message]) => ({ field, message }))),
        )
      : undefined,
  };
  if (hasNull(input.params)) throw notFound();
  if (hasNull(input)) throw badRequest('body', 'There is a character here that cannot be kept.');
  return input;
}

function checkAccess(access: Access, viewer: Viewer | null) {
  if (access === 'visitor') return;
  if (!viewer) throw signInRequired();
  if (access === 'moderator' && !viewer.person.moderator) throw notAllowed();
}

const shared = { 'Cache-Control': 'private, no-cache', Vary: 'Cookie' };

interface Reply {
  status: number;
  etag: string | null;
  body: string | null;
}

const DAY = 86_400_000;

/**
 * Whose reply is looked up again for a repeat, and not kept. A rack can be large, so keeping one for
 * every change would let one person fill the disk, and it can name somebody who has since closed theirs.
 */
const viewAfter: Partial<Record<OperationId, OperationId>> = {
  addItem: 'getMyRack',
  importItems: 'getMyRack',
  installWant: 'getMyRack',
  addWant: 'listWants',
};

/** The stored reply to an earlier use of this key, if there was one. */
async function earlierReply(db: Db, me: Person, key: string, fingerprint: Buffer): Promise<Reply | null> {
  const stored = await first<Reply & { fingerprint: Buffer }>(
    db,
    'select status, etag, body, fingerprint from replies where person_id = $1 and key = $2 and created_at > $3',
    [me.id, key, new Date(Date.now() - DAY)],
  );
  if (!stored) return null;
  if (!stored.fingerprint.equals(fingerprint)) {
    throw invalid([{ field: 'Idempotency-Key', message: 'This key was already used for something else.' }]);
  }
  return stored;
}

const respond = ({ status, etag, body }: Reply, headers: Headers) => {
  if (etag) headers.set('ETag', etag);
  if (body !== null) headers.set('Content-Type', 'application/json');
  return new Response(body, { status, headers });
};

/**
 * Answers one request: who is asking, what was sent, then the handler, all in one transaction. The
 * reply is checked against the contract before anything is stored.
 */
async function answerMatch(
  services: Services,
  routeFor: (operation: OperationId) => Route,
  match: Match,
  request: Request,
  text: string,
) {
  const { operation, endpoint } = match;
  const { pool, limiter, origins } = services;
  const route = routeFor(operation);
  const url = new URL(request.url);
  const address = visitorAddress(request);
  const readOnly = endpoint.method === 'GET';
  let later: (() => Promise<void>)[] = [];

  const response = await transaction(pool, { readOnly }, async (db) => {
    later = [];
    if (!readOnly) checkSameOrigin(request, origins);
    const viewer = await viewerOf(db, request, !readOnly);
    if (!readOnly && viewer && request.headers.get('X-CSRF-Token') !== viewer.csrf) throw notAllowed();
    checkAccess(route.access, viewer);
    if (readOnly && viewer) limiter.attempt('memberReads', `${viewer.person.id} ${address}`);
    if (readOnly && !viewer) limiter.attempt('visitorReads', address);
    const input = readInput(match, url, text);
    const me = viewer?.person ?? null;

    const key = request.headers.get('Idempotency-Key') ?? '';
    const fingerprint = hashOf(`${operation} ${url.pathname} ${text}`);
    let earlier: Reply | null = null;
    if (endpoint.idempotent && me) {
      if (!key || key.length > 200) throw badRequest('Idempotency-Key', 'This header is needed.');
      earlier = await earlierReply(db, me, key, fingerprint);
      if (earlier && earlier.body !== '') return respond(earlier, new Headers(shared));
    }
    if (operation === 'signOutElsewhere' && viewer) limiter.attempt('signOutsElsewhere', viewer.csrf);
    else if (!readOnly && me) limiter.attempt('changes', me.id);
    if (endpoint.ifMatch && me && !earlier) {
      const wanted = request.headers.get('If-Match');
      if (!wanted) throw matchRequired();
      if (wanted !== etagOf(me)) throw rackChanged();
    }

    const headers = new Headers(shared);
    const reply: Reply = { status: earlier?.status ?? 200, etag: null, body: null };
    // Done already: only what it led to is looked up again.
    const handler = earlier ? routeFor(viewAfter[operation] ?? operation) : route;
    const output = await handler.answer({
      ...services,
      ...(input as Pick<Context<OperationId, Access>, 'params' | 'query' | 'body'>),
      db,
      request,
      me,
      csrf: viewer?.csrf ?? '',
      now: new Date(),
      site: siteFor(request, origins),
      address,
      header: (name, value) => headers.set(name, value),
      status: (status) => {
        reply.status = status;
      },
      after: (work) => later.push(work),
    });

    const checked = endpoint.response.safeParse(output);
    if (!checked.success) {
      const where = checked.error.issues.map((issue) => issue.path.join('.') || '(root)').join(', ');
      throw new Error(`The reply for ${operation} breaks the contract at: ${where}`);
    }
    if (checked.data === null) reply.status = 204;
    else reply.body = JSON.stringify(checked.data);
    // Every reply that is the signed-in person's own rack carries its version.
    if (me && checked.data !== null && typeof checked.data === 'object' && 'linkKey' in checked.data) {
      const now = await first<{ version: number }>(db, 'select version from people where id = $1', [me.id]);
      if (now) reply.etag = etagOf({ ...me, ...now });
    }
    if (endpoint.idempotent && me && !earlier) {
      await db.rows(
        `insert into replies (person_id, key, fingerprint, status, etag, body, created_at)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (person_id, key) do update set fingerprint = excluded.fingerprint,
           status = excluded.status, etag = excluded.etag, body = excluded.body, created_at = excluded.created_at`,
        [
          me.id,
          key,
          fingerprint,
          reply.status,
          reply.etag,
          viewAfter[operation] ? '' : reply.body,
          new Date(),
        ],
      );
    }
    return respond(reply, headers);
  });

  for (const work of later) {
    work().catch((error: unknown) => console.error(`After ${operation}:`, describe(error)));
  }
  return response;
}

/** What went wrong, without the values that were being stored. */
export function describe(error: unknown): string {
  if (!(error instanceof Error)) return 'Something that is not an error was thrown';
  const code = errorCode(error);
  return code ? `database error ${code}: ${error.message}` : (error.stack ?? error.message);
}

const UNIQUE = '23505';

export function createAnswer(services: Services, routes: Route[]) {
  const byOperation = new Map(routes.map((route) => [route.operation, route]));
  const routeFor = (operation: OperationId): Route => {
    const route = byOperation.get(operation);
    if (!route) throw notFound();
    return route;
  };

  /** Answers one `/v1` request. Never throws. */
  return async function answer(request: Request): Promise<Response> {
    const started = performance.now();
    const { pathname } = new URL(request.url);
    // The operation and not the path, which can hold a handle somebody was only wondering about.
    let what = 'unknown';
    let response: Response;
    let reference = '';
    try {
      const match = matchPath(request.method, pathname);
      what = match.operation;
      const text = match.endpoint.body ? await request.text() : '';
      response = await answerMatch(services, routeFor, match, request, text);
    } catch (error) {
      let problem = error;
      // Two people reached for the same handle or address at the same moment.
      if (errorCode(error) === UNIQUE) problem = taken('Someone was just ahead of you. Please try again.');
      if (!(problem instanceof ServiceProblem)) {
        problem = unavailable();
        reference = (problem as ServiceProblem).reference;
        console.error(`${reference} ${what}:`, describe(error));
      }
      const refusal = problem as ServiceProblem;
      reference = refusal.reference;
      response = refusal.toResponse();
      if (refusal.status === 405) response.headers.set('Allow', allowedMethods(pathname).join(', '));
    }
    const took = Math.round(performance.now() - started);
    console.log(`${request.method} ${what} ${response.status} ${took}ms${reference && ` ${reference}`}`);
    return response;
  };
}
