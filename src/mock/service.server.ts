/**
 * The sample service. `answerFromMock` takes one `/v1` request and answers it
 * as the real service would. It runs on the server only.
 *
 * One address is not part of the contract: `GET /v1/mock/outbox?email=…`
 * returns `{ link }`, the sign-in link that would have been e-mailed, or null.
 */
import { getResponse } from 'msw';
import { type Endpoint, type OperationId, endpoints } from '~/api/contract/endpoints';
import { forcedResponse, networkDelay } from './behaviour';
import { outboxLink } from './email-links';
import { ServiceProblem, notAllowed, notFound, wrongMethod } from '~/rules/problems';
import { routes } from './routes';
import { checkSameOrigin, viewerOf } from './session';

const handlers = new Map(routes.map((route) => [route.operation, route.handler]));

const paths = (Object.entries(endpoints) as [OperationId, Endpoint][]).map(([operation, endpoint]) => ({
  operation,
  method: endpoint.method,
  pattern: new RegExp(`^/v1${endpoint.path.replace(/:\w+/g, '[^/]+')}$`),
}));

function operationFor(method: string, pathname: string): OperationId {
  const matching = paths.filter((path) => path.pattern.test(pathname));
  if (matching.length === 0) throw notFound();
  const found = matching.find((path) => path.method === method);
  if (!found) throw wrongMethod();
  return found.operation;
}

/** Refuses a change from another site, or from a signed-in page without its token. */
function checkForgery(request: Request): void {
  if (request.method === 'GET') return;
  checkSameOrigin(request);
  const viewer = viewerOf(request);
  if (viewer && request.headers.get('X-CSRF-Token') !== viewer.csrf) throw notAllowed();
}

export async function answerFromMock(request: Request): Promise<Response> {
  const url = new URL(request.url);
  try {
    if (url.pathname === '/v1/mock/outbox' && request.method === 'GET') {
      return Response.json(
        { link: outboxLink(url.searchParams.get('email') ?? '') },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const operation = operationFor(request.method, url.pathname);
    const forced = await forcedResponse(request, operation);
    await networkDelay();
    if (forced) return forced;
    checkForgery(request);
    const handler = handlers.get(operation);
    const response = handler && (await getResponse([handler], request));
    if (!response) throw notFound();
    return response;
  } catch (error) {
    if (!(error instanceof ServiceProblem)) throw error;
    const response = error.toResponse();
    if (error.status === 405) {
      const allowed = paths.filter((path) => path.pattern.test(url.pathname)).map((path) => path.method);
      response.headers.set('Allow', allowed.join(', '));
    }
    return response;
  }
}
