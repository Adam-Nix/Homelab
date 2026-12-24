import type { BrowserContext } from '@playwright/test';
import type { OperationId } from '../../src/api/contract/endpoints';
import { baseURL } from './base-url';
import { allowStatus } from './console';

export type Failure = number | 'malformed' | 'offline' | 'slow';

/** What the browser may then see: the page answers 502 or 503, and `/v1` itself 500. */
function statusesFor(failure: Failure) {
  if (typeof failure === 'number') return [failure];
  if (failure === 'malformed') return [502];
  return failure === 'offline' ? [500, 503] : [];
}

/** Makes the mock fail one operation for this context. Returns what puts it right. */
export async function forceFailure(context: BrowserContext, operation: OperationId | '*', status: Failure) {
  const value = encodeURIComponent(JSON.stringify({ operation, status }));
  await context.addCookies([{ name: 'mock_force', value, url: baseURL }]);
  allowStatus(context, ...statusesFor(status));
  return () => context.clearCookies({ name: 'mock_force' });
}
