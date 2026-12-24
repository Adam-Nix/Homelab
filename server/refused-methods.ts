import type { RequestHandler } from 'express';

/**
 * A page cannot be asked for with TRACE: building a `Request` from it throws, which is a 500.
 * Node's parser turns away the other such names itself, and CONNECT never gets this far.
 */
export const refuseMethods: RequestHandler = (request, response, next) => {
  if (request.method !== 'TRACE') {
    next();
    return;
  }
  response.status(405).set('Allow', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
  response.type('text').send('That method is not allowed.');
};
