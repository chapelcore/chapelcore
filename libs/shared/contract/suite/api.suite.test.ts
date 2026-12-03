// api.suite.test.ts — the contract suite: real requests to a running API, every reply judged
// against openapi.json and the schemas.
// Why: the contract (schemas, fixtures, openapi.json) is only a promise until a real backend is
// asked. This suite asks it, so any backend that claims the contract — Laravel now, a
// PostgreSQL-backed run in Phase 3, a second backend in Phase 12 — passes or fails the same
// tests (phase-1.md §6.6, E4).
// How it connects: needs two addresses, CHAPELCORE_CONTRACT_API_BASE (a working API) and
// CHAPELCORE_CONTRACT_API_BASE_DOWN (one whose database is unreachable, so /health says
// "down"); `pnpm contract:suite` starts the Laravel test stack and sets both. It fails, never
// skips, when either is missing. One file, in a fixed order, because the rate-limit test must
// come last and Vitest promises no order between files.

import { afterAll, beforeAll, expect, test } from 'vitest';
import { checkResponse, createCoverage, type Checked } from './check-response.js';
import { loadInvalidFixtures, loadValidFixtures } from '../tests/ts/support.js';

const coverage = createCoverage();
let apiBase = '';
let downBase = '';

beforeAll(() => {
  const ok = process.env.CHAPELCORE_CONTRACT_API_BASE;
  const down = process.env.CHAPELCORE_CONTRACT_API_BASE_DOWN;
  if (ok === undefined || ok === '' || down === undefined || down === '') {
    throw new Error(
      'Set CHAPELCORE_CONTRACT_API_BASE and CHAPELCORE_CONTRACT_API_BASE_DOWN (run `pnpm contract:suite`).',
    );
  }
  apiBase = ok.replace(/\/+$/, '');
  downBase = down.replace(/\/+$/, '');
});

interface Reply {
  readonly status: number;
  readonly headers: Headers;
  readonly json: unknown;
  readonly checked: Checked;
}

/** Sends one request, checks the reply against the contract, and records it for coverage. */
async function call(base: string, method: string, path: string, body?: string): Promise<Reply> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = body;
    init.headers = { 'Content-Type': 'application/json' };
  }
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  const checked = checkResponse({
    method,
    path,
    status: response.status,
    headers: response.headers,
    body: text,
  });
  coverage.record(checked);
  expect(checked.problems, `${method} ${path} -> ${String(response.status)}`).toEqual([]);
  const json: unknown = text === '' ? null : JSON.parse(text);
  return { status: response.status, headers: response.headers, json, checked };
}

function validReport(): string {
  const fixture = loadValidFixtures().find(
    (f) => f.schema === 'client-error-report' && f.name === 'admin',
  );
  return JSON.stringify(fixture?.data);
}

function errorOf(reply: Reply): { code: string; fields: Record<string, string[]> } {
  return (reply.json as { error: { code: string; fields: Record<string, string[]> } }).error;
}

test('GET /health answers 200', async () => {
  const reply = await call(apiBase, 'GET', '/health');
  expect(reply.status).toBe(200);
  const status = (reply.json as { data: { status: string } }).data.status;
  expect(['ok', 'degraded']).toContain(status);
});

test('GET /health on the API whose database is unreachable answers 503 "down"', async () => {
  const reply = await call(downBase, 'GET', '/health');
  expect(reply.status).toBe(503);
  const data = (
    reply.json as { data: { status: string; checks: { name: string; status: string }[] } }
  ).data;
  expect(data.status).toBe('down');
  expect(data.checks.find((c) => c.name === 'database')?.status).toBe('down');
});

test('an unknown path answers 404 NOT_FOUND', async () => {
  const reply = await call(apiBase, 'GET', '/nope');
  expect(reply.status).toBe(404);
  expect(errorOf(reply).code).toBe('NOT_FOUND');
});

test('the wrong method answers 405 METHOD_NOT_ALLOWED', async () => {
  const reply = await call(apiBase, 'GET', '/diagnostics/client-errors');
  expect(reply.status).toBe(405);
  expect(errorOf(reply).code).toBe('METHOD_NOT_ALLOWED');
});

test('a valid report is accepted with 202 and no body', async () => {
  const reply = await call(apiBase, 'POST', '/diagnostics/client-errors', validReport());
  expect(reply.status).toBe(202);
  expect(reply.json).toBeNull();
});

test('an invalid report answers 422 VALIDATION_FAILED with a message for the field', async () => {
  const invalid = loadInvalidFixtures().find(
    (f) => f.schema === 'client-error-report' && f.name === 'empty-message',
  );
  const reply = await call(
    apiBase,
    'POST',
    '/diagnostics/client-errors',
    JSON.stringify(invalid?.data),
  );
  expect(reply.status).toBe(422);
  expect(errorOf(reply).code).toBe('VALIDATION_FAILED');
  expect(Object.keys(errorOf(reply).fields)).toContain('message');
});

test('a body over 8 KB answers 413 PAYLOAD_TOO_LARGE', async () => {
  const oversized = JSON.stringify({ ...JSON.parse(validReport()), padding: 'x'.repeat(9000) });
  const reply = await call(apiBase, 'POST', '/diagnostics/client-errors', oversized);
  expect(reply.status).toBe(413);
  expect(errorOf(reply).code).toBe('PAYLOAD_TOO_LARGE');
});

test('reports beyond the limit answer 429 RATE_LIMITED with Retry-After', async () => {
  // The three requests above already count: the limit is 10 a minute, so the 11th at the latest.
  let limited: Reply | undefined;
  for (let attempt = 0; attempt < 8 && limited === undefined; attempt += 1) {
    const reply = await call(apiBase, 'POST', '/diagnostics/client-errors', validReport());
    if (reply.status === 429) {
      limited = reply;
    }
  }
  expect(limited, 'a 429 within 11 requests').toBeDefined();
  expect(errorOf(limited as Reply).code).toBe('RATE_LIMITED');
  // Retry-After is not declared in openapi.json, so it is checked here as an extra.
  expect(Number((limited as Reply).headers.get('retry-after'))).toBeGreaterThan(0);
});

afterAll(() => {
  // Every status openapi.json declares must have been seen. getHealth has no error that can be
  // made to happen on request, so its "default" is the one exemption.
  const missing = coverage.missing().filter((entry) => entry !== 'getHealth default');
  expect(missing, 'declared statuses never seen').toEqual([]);
});
