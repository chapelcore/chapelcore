// check-response.ts — judges one API reply against openapi.json and the schemas.
// Why: the contract suite (api.suite.test.ts) must apply one rule set to every reply, so a
// backend can't pass by being checked loosely in one place and strictly in another.
// How it connects: reads openapi.json and the schemas through tests/ts/support.ts; used by
// suite/api.suite.test.ts and by its own offline tests in tests/ts/check-response.test.ts.

import { join } from 'node:path';
import { CONTRACT_ROOT, createValidator, readJson, schemaId } from '../tests/ts/support.js';

/** One reply as received: the request's method and path (relative to the API base) and the reply. */
export interface Observed {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly headers: Headers;
  readonly body: string;
}

export interface Checked {
  /** The openapi operation the request matched, or null for an unknown path or method. */
  readonly operationId: string | null;
  /** declared: the status is listed; default: covered by `default`; unmatched: no operation. */
  readonly kind: 'declared' | 'default' | 'unmatched';
  readonly status: number;
  /** What is wrong with the reply; empty when it keeps the contract. */
  readonly problems: string[];
}

export interface Coverage {
  record(checked: Checked): void;
  /** Every declared status (and `default`) not yet seen in a reply that kept the contract. */
  missing(): string[];
}

interface ResponseSpec {
  readonly content?: Record<string, { schema: { $ref: string } }>;
}

interface Operation {
  readonly operationId: string;
  readonly responses: Record<string, ResponseSpec>;
}

interface OpenApi {
  readonly paths: Record<string, Record<string, Operation>>;
}

const openapi = readJson(join(CONTRACT_ROOT, 'openapi.json')) as OpenApi;
const ajv = createValidator();

/** "schemas/health-response.schema.json" becomes that schema's id. */
function idOfRef(ref: string): string {
  const file = ref.split('/').pop() ?? ref;
  return schemaId(file.replace('.schema.json', ''));
}

function validates(schema: string, data: unknown): boolean {
  return ajv.validate(schema, data);
}

export function checkResponse(observed: Observed): Checked {
  const { method, path, status, headers, body } = observed;
  const problems: string[] = [];

  const operation = openapi.paths[path]?.[method.toLowerCase()];
  const declared = operation?.responses[String(status)];
  const kind: Checked['kind'] =
    operation === undefined ? 'unmatched' : declared === undefined ? 'default' : 'declared';

  // A declared status is judged by its own schema (or must have no body); anything else,
  // including an unknown path, must be an ErrorEnvelope.
  const declaredRef = declared?.content?.['application/json']?.schema.$ref;
  const bodyAllowed = kind !== 'declared' || declaredRef !== undefined;
  const bodySchema =
    kind === 'declared' && declaredRef !== undefined
      ? idOfRef(declaredRef)
      : schemaId('error-envelope');

  if (kind === 'default' && operation?.responses.default === undefined) {
    problems.push(`status ${String(status)} is not declared`);
  }

  let json: unknown;
  let parsed = false;
  if (body === '') {
    if (bodyAllowed) {
      problems.push('the body is empty, but the contract describes one');
    }
  } else if (!bodyAllowed) {
    problems.push(`status ${String(status)} must have no body`);
  } else {
    const contentType = headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      problems.push(`Content-Type is "${contentType}", not application/json`);
    }
    try {
      json = JSON.parse(body);
      parsed = true;
    } catch {
      problems.push('the body is not JSON');
    }
    if (parsed && !validates(bodySchema, json)) {
      const name = bodySchema.split('/').pop() ?? bodySchema;
      problems.push(`the body does not match ${name}: ${ajv.errorsText(ajv.errors)}`);
    }
  }

  // X-Request-Id: on every reply, a reference code, and equal to meta.requestId when there is a body.
  const requestId = headers.get('x-request-id');
  if (requestId === null) {
    problems.push('X-Request-Id is missing');
  } else if (!validates(schemaId('ref-code'), requestId)) {
    problems.push(`X-Request-Id "${requestId}" is not a reference code`);
  } else if (parsed) {
    const metaId = (json as { meta?: { requestId?: unknown } } | null)?.meta?.requestId;
    if (metaId !== requestId) {
      problems.push(`X-Request-Id "${requestId}" differs from meta.requestId`);
    }
  }

  return { operationId: operation?.operationId ?? null, kind, status, problems };
}

export function createCoverage(): Coverage {
  const wanted = Object.values(openapi.paths).flatMap((methods) =>
    Object.values(methods).flatMap((operation) =>
      Object.keys(operation.responses).map((status) => `${operation.operationId} ${status}`),
    ),
  );
  const seen = new Set<string>();
  return {
    record(checked) {
      // Unmatched replies belong to no operation, and a reply with problems proves nothing.
      if (checked.operationId === null || checked.problems.length > 0) {
        return;
      }
      const status = checked.kind === 'declared' ? String(checked.status) : 'default';
      seen.add(`${checked.operationId} ${status}`);
    },
    missing: () => wanted.filter((entry) => !seen.has(entry)),
  };
}
