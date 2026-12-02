// check-response.ts — judges one API reply against openapi.json and the schemas.
// Why: the contract suite (api.suite.test.ts) must apply one rule set to every reply, so a
// backend can't pass by being checked loosely in one place and strictly in another.
// How it connects: used by suite/api.suite.test.ts and by its own offline tests in
// tests/ts/check-response.test.ts. This is a stub: the checker is written in the next commit.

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

export function checkResponse(observed: Observed): Checked {
  return { operationId: null, kind: 'unmatched', status: observed.status, problems: [] };
}

export function createCoverage(): Coverage {
  return { record: () => undefined, missing: () => [] };
}
