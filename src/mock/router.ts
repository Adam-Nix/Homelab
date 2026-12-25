import { http, HttpResponse } from 'msw/http';
import type { HttpHandler } from 'msw/http';
import type * as z from 'zod/mini';
import { type Endpoint, type Endpoints, type OperationId, endpoints } from '~/api/contract/endpoints';
import type { Output } from '~/api/contract/endpoints';
import type { Access } from './access';
import {
  badRequest,
  invalid,
  matchRequired,
  ServiceProblem,
  notAllowed,
  notFound,
  rackChanged,
  signInRequired,
} from '~/rules/problems';
import type { PersonRecord } from './records';
import { viewerOf, type Viewer } from './session';
import { type StoredResponse, store } from './store';

type Parsed<K extends OperationId, P extends 'params' | 'query' | 'body'> =
  Endpoints[K] extends Record<P, infer S extends z.ZodMiniType> ? z.output<S> : undefined;

export interface Context<K extends OperationId, A extends Access> {
  request: Request;
  params: Parsed<K, 'params'>;
  query: Parsed<K, 'query'>;
  body: Parsed<K, 'body'>;
  /** The signed-in person. Never null where the route asks for one. */
  me: A extends 'visitor' ? PersonRecord | null : PersonRecord;
  viewer: Viewer | null;
  /** Sets a header on the reply. */
  header: (name: string, value: string) => void;
  status: (status: number) => void;
}

export interface Route {
  operation: OperationId;
  handler: HttpHandler;
}

export const etagOf = (person: PersonRecord) => `"v${person.rack.version}"`;

const verbs = { GET: 'get', POST: 'post', PUT: 'put', PATCH: 'patch', DELETE: 'delete' } as const;

function checkAccess(access: Access, viewer: Viewer | null) {
  if (access === 'visitor') return;
  if (!viewer) throw signInRequired();
  if (access === 'moderator' && !viewer.person.moderator) throw notAllowed();
}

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

async function readInput(endpoint: Endpoint, request: Request, params: unknown) {
  const text = endpoint.body ? await request.text() : '';
  let body: unknown;
  if (endpoint.body) {
    try {
      body = JSON.parse(text);
    } catch {
      throw badRequest('body', 'This is not JSON.');
    }
  }
  const search = [...new URL(request.url).searchParams].filter(([, value]) => value !== '');
  return {
    text,
    input: () => ({
      // A badly formed handle or id is simply something that does not exist.
      params: endpoint.params ? parse(endpoint.params, params, () => notFound()) : undefined,
      query: endpoint.query
        ? parse(endpoint.query, Object.fromEntries(search), ([first]) =>
            badRequest(first?.[0] ?? 'query', first?.[1] ?? 'Please check this.'),
          )
        : undefined,
      body: endpoint.body
        ? parse(endpoint.body, body, (errors) =>
            invalid(errors.map(([field, message]) => ({ field, message }))),
          )
        : undefined,
    }),
  };
}

/** What is kept of an earlier use of this key, if there was one. */
function earlierUse(key: string, fingerprint: string) {
  const { replies } = store();
  const stored = replies.get(key);
  if (!stored || Date.now() - stored.at > 86_400_000) return null;
  if (stored.fingerprint !== fingerprint) {
    throw invalid([{ field: 'Idempotency-Key', message: 'This key was already used for something else.' }]);
  }
  return stored;
}

/**
 * Builds the handler for one operation in the contract. It checks who is asking
 * and what was sent, then checks the reply against the contract too. `again` is
 * the answer to a repeat of what is done already: a rack or a list as it is now.
 */
export function on<K extends OperationId, A extends Access>(
  operation: K,
  { access, again }: { access: A; again?: (context: Context<K, A>) => Output<K> },
  answer: (context: Context<K, A>) => Output<K>,
): Route {
  const endpoint: Endpoint = endpoints[operation];

  const handler = http[verbs[endpoint.method]](`*/v1${endpoint.path}`, async ({ request, params }) => {
    try {
      const signedIn = viewerOf(request);
      checkAccess(access, signedIn);
      const read = await readInput(endpoint, request, params);

      // Nothing below waits, so two requests cannot interleave between check and change.
      const viewer = viewerOf(request);
      checkAccess(access, viewer);
      const input = read.input();
      const me = viewer?.person ?? null;

      let replayKey: string | null = null;
      let earlier: StoredResponse | null = null;
      const fingerprint = `${operation} ${new URL(request.url).pathname} ${read.text}`;
      if (endpoint.idempotent) {
        const key = request.headers.get('Idempotency-Key');
        if (!key || key.length > 200 || !me) throw badRequest('Idempotency-Key', 'This header is needed.');
        replayKey = `${me.handle} ${key}`;
        earlier = earlierUse(replayKey, fingerprint);
        if (earlier && !again) {
          return new HttpResponse(earlier.body, { status: earlier.status, headers: earlier.headers });
        }
      }

      if (endpoint.ifMatch && me && !earlier) {
        const match = request.headers.get('If-Match');
        if (!match) throw matchRequired();
        if (match !== etagOf(me)) throw rackChanged();
      }

      const headers = new Headers({ 'Cache-Control': 'private, no-cache', Vary: 'Cookie' });
      let status = earlier?.status ?? 200;
      const output = (earlier && again ? again : answer)({
        request,
        ...input,
        me,
        viewer,
        header: (name: string, value: string) => headers.set(name, value),
        status: (next: number) => {
          status = next;
        },
      } as Context<K, A>);

      const checked = endpoint.response.safeParse(output);
      if (!checked.success) {
        const where = checked.error.issues.map((issue) => issue.path.join('.') || '(root)').join(', ');
        throw new Error(`The mock built a reply for ${operation} that breaks the contract at: ${where}`);
      }
      // Every reply that is the signed-in person's own rack carries its version.
      const owner = viewer && store().people.get(viewer.person.handle);
      if (owner && checked.data !== null && typeof checked.data === 'object' && 'linkKey' in checked.data) {
        headers.set('ETag', etagOf(owner));
      }

      const body = checked.data === null ? null : JSON.stringify(checked.data);
      if (body === null) status = 204;
      else headers.set('Content-Type', 'application/json');
      if (replayKey && !earlier) {
        store().replies.set(replayKey, {
          fingerprint,
          status,
          headers: [...headers],
          body,
          at: Date.now(),
        });
      }
      return new HttpResponse(body, { status, headers });
    } catch (error) {
      if (error instanceof ServiceProblem) return error.toResponse();
      throw error;
    }
  });

  return { operation, handler };
}
