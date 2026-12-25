import { newId } from '~/rules/new-id';
import type { ApiClient, ApiResult, CallOptions } from './client';
import { type Endpoint, type OperationId, endpoints } from './contract/endpoints';
import { Problem } from './contract/primitives';
import { ApiError, MalformedResponseError, OfflineError } from './errors';

interface HttpClientOptions {
  /** Origin and version prefix, for example `https://api.example.com/v1`. */
  baseUrl: string;
  fetch: (request: Request) => Promise<Response>;
  /** Headers added to every request, such as a forwarded cookie on the server. */
  headers?: Record<string, string>;
  csrfToken: () => string | null;
  /** Asked once when a change is refused. A new token means the change is worth sending again. */
  renewCsrfToken?: (sent: string) => Promise<string | null>;
}

const csrfHeader = 'X-CSRF-Token';

interface LooseInput {
  params?: Record<string, string>;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  ifMatch?: string;
}

function buildUrl(baseUrl: string, endpoint: Endpoint, input: LooseInput) {
  const path = endpoint.path.replace(/:(\w+)/g, (_, name: string) =>
    encodeURIComponent(input.params?.[name] ?? ''),
  );
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(input.query ?? {})) {
    if (value !== undefined && value !== '') query.set(key, `${value}`);
  }
  const search = query.toString();
  return `${baseUrl}${path}${search ? `?${search}` : ''}`;
}

async function toError(operation: string, response: Response) {
  const body: unknown = await response.json().catch(() => null);
  const problem = Problem.safeParse(body);
  if (problem.success) return new ApiError(problem.data);
  // A proxy or gateway in front of the service can answer without problem JSON.
  if (response.status >= 400) {
    return new ApiError({
      type: 'about:blank',
      title: response.statusText || 'Error',
      status: response.status,
    });
  }
  return new MalformedResponseError(operation, 'unexpected status');
}

export function createHttpClient(options: HttpClientOptions): ApiClient {
  async function call(operation: OperationId, input: LooseInput = {}, callOptions: CallOptions = {}) {
    const endpoint: Endpoint = endpoints[operation];
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json, application/problem+json');
    if (endpoint.method !== 'GET') headers.set(csrfHeader, options.csrfToken() ?? '');
    if (input.body !== undefined) headers.set('Content-Type', 'application/json');
    if (input.ifMatch) headers.set('If-Match', input.ifMatch);
    if (endpoint.idempotent) {
      headers.set('Idempotency-Key', callOptions.idempotencyKey ?? newId());
    }

    const request = new Request(buildUrl(options.baseUrl, endpoint, input), {
      method: endpoint.method,
      headers,
      credentials: 'same-origin',
      ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
      ...(callOptions.signal ? { signal: callOptions.signal } : {}),
    });

    const send = async (outgoing: Request) => {
      try {
        return await options.fetch(outgoing);
      } catch (error) {
        if (callOptions.signal?.aborted) throw error;
        throw new OfflineError('The service could not be reached.', { cause: error });
      }
    };
    // Sending uses up a request's body, so a possible second try needs its own copy.
    const again = endpoint.method === 'GET' || !options.renewCsrfToken ? null : request.clone();
    let response = await send(request);
    if (again && response.status === 403) {
      const sent = again.headers.get(csrfHeader) ?? '';
      const token = await options.renewCsrfToken?.(sent).catch(() => null);
      if (token && token !== again.headers.get(csrfHeader)) {
        again.headers.set(csrfHeader, token);
        response = await send(again);
      }
    }
    if (!response.ok) throw await toError(operation, response);

    const body: unknown = response.status === 204 ? null : await response.json().catch(() => undefined);
    const parsed = endpoint.response.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new MalformedResponseError(operation, `${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`);
    }
    return {
      data: parsed.data,
      etag: response.headers.get('ETag'),
      savedAt: response.headers.get('X-Saved-At'),
    } satisfies ApiResult<unknown>;
  }

  const client = Object.fromEntries(
    (Object.keys(endpoints) as OperationId[]).map((operation) => [
      operation,
      (input?: LooseInput, callOptions?: CallOptions) => call(operation, input, callOptions),
    ]),
  );
  // Object.fromEntries loses the link between each key and its types; `endpoints` guarantees it.
  return client as unknown as ApiClient;
}
