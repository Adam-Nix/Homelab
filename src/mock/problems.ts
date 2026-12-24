import { problemTypes } from '~/api/errors';
import { code, secureRandom } from './prng';

interface ProblemExtras {
  detail?: string;
  errors?: { field: string; message: string }[];
  retryAfterSeconds?: number;
}

export class MockProblem extends Error {
  readonly status: number;
  readonly type: string;
  readonly extras: ProblemExtras;

  constructor(status: number, type: string, title: string, extras: ProblemExtras = {}) {
    super(title);
    this.status = status;
    this.type = type;
    this.extras = extras;
  }

  toResponse(): Response {
    const { retryAfterSeconds } = this.extras;
    const headers = new Headers({
      'Content-Type': 'application/problem+json',
      'Cache-Control': 'private, no-cache',
      Vary: 'Cookie',
    });
    if (retryAfterSeconds !== undefined) headers.set('Retry-After', String(retryAfterSeconds));
    const body = {
      type: this.type,
      title: this.message,
      status: this.status,
      reference: code(secureRandom, 8),
      ...this.extras,
    };
    return new Response(JSON.stringify(body), { status: this.status, headers });
  }
}

type FieldErrors = NonNullable<ProblemExtras['errors']>;

export const badRequest = (field: string, message: string) =>
  new MockProblem(400, problemTypes.validation, 'That request could not be read.', {
    errors: [{ field, message }],
  });
export const invalid = (errors: FieldErrors) =>
  new MockProblem(422, problemTypes.validation, 'Please check what you entered.', { errors });
export const invalidField = (field: string, message: string) => invalid([{ field, message }]);
export const looksSecret = (errors: FieldErrors) =>
  new MockProblem(
    422,
    problemTypes.looksSecret,
    'This looks like a key or a password, so it was not saved.',
    {
      errors,
    },
  );
export const looksPrivate = (errors: FieldErrors) =>
  new MockProblem(422, problemTypes.looksPrivate, 'This may give away something private.', { errors });
export const signInRequired = () =>
  new MockProblem(401, '/problems/sign-in-required', 'Please sign in to carry on.');
export const notAllowed = () =>
  new MockProblem(403, '/problems/not-allowed', 'This is not available to you.');
export const notFound = () => new MockProblem(404, '/problems/not-found', 'There is nothing here.');
export const wrongMethod = () => new MockProblem(405, '/problems/not-allowed', 'That cannot be done here.');
export const taken = (title: string) => new MockProblem(409, '/problems/taken', title);
export const rackChanged = () =>
  new MockProblem(412, problemTypes.rackChanged, 'Your rack changed somewhere else. Here is a fresh start.');
export const matchRequired = () =>
  new MockProblem(428, '/problems/match-required', 'We need to know which version you were editing.');
export const tooMany = (retryAfterSeconds: number) =>
  new MockProblem(429, '/problems/too-many-requests', 'That was a lot at once. Please wait a moment.', {
    retryAfterSeconds,
  });
export const unavailable = (status = 500) =>
  new MockProblem(status, '/problems/unavailable', 'Something went wrong on our side.');
