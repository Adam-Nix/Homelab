/** Writes docs/openapi.json and the hand-off's access table from the Zod contract. Run with `npm run openapi`. */
import { readFile, writeFile } from 'node:fs/promises';
import { format } from 'prettier';
import { createServer } from 'vite';
import type { Endpoint, OperationId } from '../src/api/contract/endpoints.ts';
import { appConfig } from '../src/app.config.ts';
import { endpointNotes } from './endpoint-notes.ts';

// The contract uses the app's import style, which Vite understands and Node does not.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
  logLevel: 'error',
});
const { endpoints } = (await vite.ssrLoadModule('/src/api/contract/endpoints.ts')) as {
  endpoints: Record<OperationId, Endpoint>;
};
const z = await import('zod/mini');
type JsonSchema = Record<string, unknown> & {
  properties?: Record<string, JsonSchema>;
  required?: string[];
};

// Named schemas become shared components instead of being written out at every use.
for (const file of ['primitives', 'catalogue', 'racks', 'account']) {
  const module = await vite.ssrLoadModule(`/src/api/contract/${file}.ts`);
  for (const [name, value] of Object.entries(module)) {
    if (value !== null && typeof value === 'object' && '_zod' in value) {
      z.globalRegistry.add(value as Endpoint['response'], { id: name });
    }
  }
}
const components: Record<string, JsonSchema> = {};

function schemaOf(schema: Endpoint['response'], io: 'input' | 'output'): JsonSchema {
  const written = JSON.stringify(
    z.toJSONSchema(schema, { target: 'draft-2020-12', io, unrepresentable: 'any' }),
  ).replaceAll('"#/$defs/', '"#/components/schemas/');
  const {
    $schema: _,
    $defs = {},
    id: __,
    ...rest
  } = JSON.parse(written) as JsonSchema & {
    $defs?: Record<string, JsonSchema>;
  };
  for (const [name, definition] of Object.entries($defs)) {
    delete definition.id;
    components[name] ??= definition;
  }
  return rest;
}

const problem = {
  description: 'Refused or failed. See RFC 9457.',
  content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } } },
};
const { Problem } = (await vite.ssrLoadModule('/src/api/contract/primitives.ts')) as {
  Problem: Endpoint['response'];
};

/** What a request that worked answers. Your own rack, alone, comes with its version. */
function success(operationId: OperationId, endpoint: Endpoint) {
  const schema = schemaOf(endpoint.response, 'output');
  if (schema.$ref === '#/components/schemas/Empty') return { 204: { description: 'Done. Nothing to say.' } };
  const answer = {
    description: 'Done.',
    ...(schema.$ref === '#/components/schemas/MyRack'
      ? { headers: { ETag: { $ref: '#/components/headers/ETag' } } }
      : {}),
    content: { 'application/json': { schema } },
  };
  return operationId === 'sendEmailLink'
    ? { 202: { ...answer, description: 'Accepted. The email follows.' } }
    : { 200: answer };
}

const paths: Record<string, Record<string, unknown>> = {};
for (const [operationId, endpoint] of Object.entries(endpoints) as [OperationId, Endpoint][]) {
  const note = endpointNotes[operationId];
  const parameters: unknown[] = [];
  for (const [place, schema] of [
    ['path', endpoint.params],
    ['query', endpoint.query],
  ] as const) {
    if (!schema) continue;
    const { properties = {}, required = [] } = schemaOf(schema, 'input');
    for (const [name, property] of Object.entries(properties)) {
      parameters.push({
        name,
        in: place,
        required: place === 'path' || required.includes(name),
        schema: property,
      });
    }
  }
  if (endpoint.ifMatch) parameters.push({ $ref: '#/components/parameters/IfMatch' });
  if (endpoint.idempotent) parameters.push({ $ref: '#/components/parameters/IdempotencyKey' });
  if (note.who !== 'anyone' && endpoint.method !== 'GET') {
    parameters.push({ $ref: '#/components/parameters/CsrfToken' });
  }

  const statuses = new Set([400, 429, 500, ...(note.problems ?? [])]);
  if (endpoint.body) statuses.add(422);
  if (note.who !== 'anyone') statuses.add(401);
  if (note.who === 'moderator' || (note.who === 'member' && endpoint.method !== 'GET')) statuses.add(403);

  const path = endpoint.path.replace(/:(\w+)/g, '{$1}');
  paths[path] ??= {};
  paths[path][endpoint.method.toLowerCase()] = {
    operationId,
    summary: note.summary,
    description: note.scope,
    'x-who': note.who,
    security: note.who === 'anyone' ? [{}] : [{ session: [] }],
    ...(parameters.length ? { parameters } : {}),
    ...(endpoint.body
      ? {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: schemaOf(endpoint.body, 'input') } },
          },
        }
      : {}),
    responses: {
      ...success(operationId, endpoint),
      ...Object.fromEntries([...statuses].sort().map((status) => [status, problem])),
    },
  };
}

schemaOf(z.object({ problem: Problem }), 'output');

const text = { type: 'string' };
const document = {
  openapi: '3.1.0',
  info: {
    title: `${appConfig.name} API`,
    version: '1.0.0',
    description:
      'Generated from the Zod contract in src/api/contract. Do not edit by hand. Requests that change something are refused unless they come from the site itself (Origin and Sec-Fetch-Site), and signed-in ones also need the CSRF token.',
  },
  servers: [{ url: '/v1' }],
  paths,
  components: {
    securitySchemes: {
      session: {
        type: 'apiKey',
        in: 'cookie',
        name: '__Host-hl_session',
        description: 'Opaque, HttpOnly, Secure, SameSite=Lax.',
      },
    },
    headers: { ETag: { description: 'Version of the rack, for If-Match.', schema: text } },
    parameters: {
      IfMatch: {
        name: 'If-Match',
        in: 'header',
        required: true,
        schema: text,
        description: 'The ETag this edit is based on. A stale one answers 412.',
      },
      IdempotencyKey: {
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        schema: text,
        description: 'A new UUID per intention. Repeating it within 24 hours repeats the first answer.',
      },
      CsrfToken: {
        name: 'X-CSRF-Token',
        in: 'header',
        required: true,
        schema: text,
        description: 'From GET /session.',
      },
    },
    schemas: components,
  },
};

await writeFile('docs/openapi.json', `${JSON.stringify(document, null, 2)}\n`);

/** The same notes as a table, for whoever builds the service. */
const rows = Object.entries(endpointNotes).map(([operation, { who, scope }]) => {
  const { method, path } = endpoints[operation as OperationId];
  return `| \`${method} ${path}\` | ${who} | ${scope} |`;
});
const table = ['| Endpoint | Who | What they may see or change |', '| --- | --- | --- |', ...rows].join('\n');
const handoff = 'docs/backend-handoff.md';
const [start, end] = ['<!-- access:start -->', '<!-- access:end -->'];
const [before = '', rest = ''] = (await readFile(handoff, 'utf8')).split(start);
const written = `${before}${start}\n\n${table}\n\n${end}${rest.split(end)[1] ?? ''}`;
await writeFile(handoff, await format(written, { parser: 'markdown' }));

await vite.close();
console.log(`docs/openapi.json: ${Object.keys(endpoints).length} operations`);
