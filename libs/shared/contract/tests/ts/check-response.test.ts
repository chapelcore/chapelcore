// check-response.test.ts — proves the contract suite's response checker catches what it must.
// Why: the suite (suite/api.suite.test.ts) is only worth trusting if its checker fails on a
// reply that breaks the contract. These tests feed it made-up replies, good and bad, with no
// API running, so a checker that waves everything through is caught here, offline.
// How it connects: tests suite/check-response.ts using the shared fixtures (support.ts), and
// runs in `pnpm test`; the suite itself runs only against a live API (`pnpm contract:suite`).

import { describe, expect, test } from 'vitest';
import { checkResponse, createCoverage, type Observed } from '../../suite/check-response.js';
import { loadValidFixtures } from './support.js';

const REF = '7F3K-92QD';

function fixture(schema: string, name: string): Record<string, unknown> {
  const found = loadValidFixtures().find((f) => f.schema === schema && f.name === name);
  if (found === undefined) {
    throw new Error(`missing fixture ${schema}/${name}`);
  }
  return found.data as Record<string, unknown>;
}

const healthOk = fixture('health-response', 'ok');
const healthDown = fixture('health-response', 'down');
const envelope = fixture('error-envelope', 'validation-failed');

/** A reply as the checker sees it; every field can be overridden to break one rule. */
function reply(overrides: Partial<Observed> & { json?: unknown } = {}): Observed {
  const { json, ...rest } = overrides;
  return {
    method: 'GET',
    path: '/health',
    status: 200,
    headers: new Headers({ 'content-type': 'application/json', 'x-request-id': REF }),
    body: JSON.stringify(json ?? healthOk),
    ...rest,
  };
}

function withHeaders(entries: Record<string, string>): Headers {
  return new Headers(entries);
}

describe('replies the contract allows', () => {
  test('a 200 health report', () => {
    const checked = checkResponse(reply());
    expect(checked).toMatchObject({ operationId: 'getHealth', kind: 'declared', status: 200 });
    expect(checked.problems).toEqual([]);
  });

  test('a 503 health report is declared, not an error', () => {
    const checked = checkResponse(reply({ status: 503, json: healthDown }));
    expect(checked).toMatchObject({ operationId: 'getHealth', kind: 'declared', status: 503 });
    expect(checked.problems).toEqual([]);
  });

  test('a 202 with no body', () => {
    const checked = checkResponse(
      reply({
        method: 'POST',
        path: '/diagnostics/client-errors',
        status: 202,
        body: '',
        headers: withHeaders({ 'x-request-id': REF }),
      }),
    );
    expect(checked).toMatchObject({ operationId: 'reportClientError', kind: 'declared' });
    expect(checked.problems).toEqual([]);
  });

  test("any other status with an error envelope is the operation's default", () => {
    const checked = checkResponse(
      reply({
        method: 'POST',
        path: '/diagnostics/client-errors',
        status: 422,
        json: envelope,
      }),
    );
    expect(checked).toMatchObject({
      operationId: 'reportClientError',
      kind: 'default',
      status: 422,
    });
    expect(checked.problems).toEqual([]);
  });

  test('an unknown path answered with an error envelope', () => {
    const checked = checkResponse(reply({ path: '/nope', status: 404, json: envelope }));
    expect(checked).toMatchObject({ operationId: null, kind: 'unmatched', status: 404 });
    expect(checked.problems).toEqual([]);
  });

  test('a method the path does not have, answered with an error envelope', () => {
    const checked = checkResponse(
      reply({ path: '/diagnostics/client-errors', status: 405, json: envelope }),
    );
    expect(checked).toMatchObject({ operationId: null, kind: 'unmatched', status: 405 });
    expect(checked.problems).toEqual([]);
  });
});

describe('replies the contract does not allow', () => {
  test('a declared operation answering a status it does not declare, without an envelope', () => {
    expect(checkResponse(reply({ status: 201 })).problems).not.toEqual([]);
  });

  test('a body that breaks the schema', () => {
    const { data } = healthOk as { data: unknown };
    expect(checkResponse(reply({ json: data })).problems).not.toEqual([]);
  });

  test('a default status whose body is not an error envelope', () => {
    expect(checkResponse(reply({ status: 500, json: healthOk })).problems).not.toEqual([]);
  });

  test('a missing X-Request-Id', () => {
    const headers = withHeaders({ 'content-type': 'application/json' });
    expect(checkResponse(reply({ headers })).problems).not.toEqual([]);
  });

  test('an X-Request-Id that is not a reference code', () => {
    const headers = withHeaders({
      'content-type': 'application/json',
      'x-request-id': '7f3k-92qd',
    });
    expect(checkResponse(reply({ headers })).problems).not.toEqual([]);
  });

  test('an X-Request-Id that differs from meta.requestId', () => {
    const headers = withHeaders({
      'content-type': 'application/json',
      'x-request-id': 'AAAA-1111',
    });
    expect(checkResponse(reply({ headers })).problems).not.toEqual([]);
  });

  test('a body that is not JSON is a problem, not an exception', () => {
    expect(checkResponse(reply({ body: '<html>oops</html>' })).problems).not.toEqual([]);
  });

  test('a body that is the JSON literal null is judged, not skipped', () => {
    expect(checkResponse(reply({ body: 'null' })).problems).not.toEqual([]);
  });

  test('a null body does not count as coverage', () => {
    const coverage = createCoverage();
    coverage.record(checkResponse(reply({ body: 'null' })));
    expect(coverage.missing()).toContain('getHealth 200');
  });

  test('a JSON body sent with another content type', () => {
    const headers = withHeaders({ 'content-type': 'text/html', 'x-request-id': REF });
    expect(checkResponse(reply({ headers })).problems).not.toEqual([]);
  });

  test('a 202 that has a body', () => {
    const checked = checkResponse(
      reply({ method: 'POST', path: '/diagnostics/client-errors', status: 202 }),
    );
    expect(checked.problems).not.toEqual([]);
  });

  test('an unknown path answered with something other than an envelope', () => {
    expect(checkResponse(reply({ path: '/nope', status: 404 })).problems).not.toEqual([]);
  });

  test('an unknown path answered without X-Request-Id', () => {
    const headers = withHeaders({ 'content-type': 'application/json' });
    expect(
      checkResponse(reply({ path: '/nope', status: 404, json: envelope, headers })).problems,
    ).not.toEqual([]);
  });
});

describe('coverage', () => {
  test('starts with every declared status missing', () => {
    expect(createCoverage().missing()).toEqual([
      'getHealth 200',
      'getHealth 503',
      'getHealth default',
      'reportClientError 202',
      'reportClientError default',
    ]);
  });

  test('a seen status stops being missing; unmatched replies count for nothing', () => {
    const coverage = createCoverage();
    coverage.record(checkResponse(reply()));
    coverage.record(checkResponse(reply({ status: 503, json: healthDown })));
    coverage.record(checkResponse(reply({ path: '/nope', status: 404, json: envelope })));
    expect(coverage.missing()).toEqual([
      'getHealth default',
      'reportClientError 202',
      'reportClientError default',
    ]);
  });

  test('a reply with problems does not count as seen', () => {
    const coverage = createCoverage();
    coverage.record(checkResponse(reply({ body: 'nope' })));
    expect(coverage.missing()).toContain('getHealth 200');
  });
});
