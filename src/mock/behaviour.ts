/** Makes the mock behave like a service across a network, including on a bad day. */
import type { OperationId } from '~/api/contract/endpoints';
import {
  type ServiceProblem,
  invalid,
  matchRequired,
  notAllowed,
  notFound,
  rackChanged,
  signInRequired,
  taken,
  tooMany,
  unavailable,
} from '~/rules/problems';
import { readCookie } from './session';
import { store } from './store';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 80 to 300 milliseconds, unless `MOCK_DELAY=0`. */
export async function networkDelay(): Promise<void> {
  if (process.env.MOCK_DELAY !== '0') await wait(80 + Math.floor(store().delayRandom() * 221));
}

const forcedProblems: Record<number, () => ServiceProblem> = {
  401: signInRequired,
  403: notAllowed,
  404: notFound,
  409: () => taken('That has already been done.'),
  412: rackChanged,
  422: () => invalid([]),
  428: matchRequired,
  429: () => tooMany(30),
};

interface Forced {
  operation?: unknown;
  status?: unknown;
}

function forcedBy(request: Request): Forced | null {
  const raw = readCookie(request, 'mock_force');
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw.startsWith('%') ? decodeURIComponent(raw) : raw);
    return typeof value === 'object' && value !== null ? value : null;
  } catch {
    return null;
  }
}

/**
 * The failure the developer panel asked for through the `mock_force` cookie, if
 * it applies here. `offline` throws, so the caller sees a network failure.
 */
export async function forcedResponse(request: Request, operation: OperationId): Promise<Response | null> {
  const forced = forcedBy(request);
  if (!forced || (forced.operation !== '*' && forced.operation !== operation)) return null;
  const { status } = forced;
  if (status === 'offline') throw new TypeError('fetch failed');
  if (status === 'slow') await wait(3000);
  if (status === 'malformed') return Response.json({ unexpected: true });
  if (typeof status !== 'number' || status < 400 || status > 599) return null;
  return (forcedProblems[status]?.() ?? unavailable(status)).toResponse();
}
