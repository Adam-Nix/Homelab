import type { Problem } from './contract/primitives';

/** Problem `type` values the front end reacts to. The full list is in the OpenAPI file. */
export const problemTypes = {
  looksPrivate: '/problems/looks-private',
  looksSecret: '/problems/looks-secret',
  validation: '/problems/validation',
  rackChanged: '/problems/rack-changed',
  matchRequired: '/problems/match-required',
  signInRequired: '/problems/sign-in-required',
  notAllowed: '/problems/not-allowed',
  notFound: '/problems/not-found',
  taken: '/problems/taken',
  tooManyRequests: '/problems/too-many-requests',
  unavailable: '/problems/unavailable',
} as const;

/** The service answered, and the answer was no. */
export class ApiError extends Error {
  override name = 'ApiError';
  readonly problem: Problem;

  constructor(problem: Problem) {
    super(problem.title);
    this.problem = problem;
  }

  get status() {
    return this.problem.status;
  }
}

/** The service could not be reached at all. */
export class OfflineError extends Error {
  override name = 'OfflineError';
}

/** The service answered with something that does not match the contract. */
export class MalformedResponseError extends Error {
  override name = 'MalformedResponseError';
  readonly operation: string;

  constructor(operation: string, detail: string) {
    super(`${operation}: ${detail}`);
    this.operation = operation;
  }
}
