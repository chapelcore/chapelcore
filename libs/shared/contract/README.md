<!--
  README.md — what the contract package holds and how to change it.
  Why: the contract is edited by hand whenever DOMAIN-MODEL.md changes, and its tests
  have rules that are easy to trip over (fixture wrapper, one broken rule per location).
  Connects to: docs/design/DOMAIN-MODEL.md (the normative model), tests/ts and tests/php
  (the self-tests), suite (the contract suite), docs/runbooks/development.md §4 (how to run them).
-->

# @chapelcore/contract · chapelcore/contract

The machine-checkable form of [DOMAIN-MODEL.md](../../../docs/design/DOMAIN-MODEL.md).
The model document is normative; these files enforce it. They change in the same PR
as the document (DOMAIN-MODEL §10).

| Folder / file | What it is |
|---|---|
| `schemas/<name>.schema.json` | One JSON Schema (draft 2020-12) per model object or notation type. `$id` is `https://chapelcore.org/contract/schemas/<name>.schema.json` (an identifier only; nothing is hosted there); `title` is the DOMAIN-MODEL name |
| `fixtures/valid/<schema>/<case>.json` | Example data that must pass |
| `fixtures/invalid/<schema>/<case>.json` | Example data that must fail, wrapped with the reason (below) |
| `redaction/<case>.json` | Shared redaction examples (DOMAIN-MODEL §5.8), each checked against `redaction-case.schema.json`. Every core library must turn `input` into exactly `expected`, and redacting `expected` again must leave it unchanged |
| `src/ContractValidator.php` | Runtime validator (PHP, opis) for other packages: `errorsInJson($json, 'health-check')` returns `{ path, keyword }` pairs, empty when valid. The self-tests use its settings too |
| `openapi.json` | OpenAPI 3.1 description of every endpoint; `info.version` is the model version |
| `tests/ts/`, `tests/php/` | The same self-tests in TypeScript (ajv) and PHP (opis) |
| `suite/` | The contract suite: `check-response.ts` (checks one reply against `openapi.json`) and `api.suite.test.ts` (sends requests to a running API). Not run by `pnpm test`; see below |

## Rules the tests enforce

- **Records are closed and complete:** an object with `properties` sets
  `additionalProperties: false` and lists every field in `required` (model rules 2 and 6).
  A map (any keys) sets `additionalProperties` to the schema of its values.
- **Nullable fields** use `"type": ["string", "null"]`; a nullable reference uses
  `"anyOf": [{ "$ref": "…" }, { "type": "null" }]`.
- **Strings are never empty** unless the model says so: `"minLength": 1` (model rule 4).
- **Every schema has at least one valid and one invalid fixture.**
- **`openapi.json` lists exactly the model's endpoints.** A new endpoint is also added to
  `ENDPOINTS` in `tests/ts/openapi.test.ts` and `tests/php/OpenApiTest.php`.
- Every body in `openapi.json` points straight at a schema file
  (`schemas/<name>.schema.json`); there is no `components` section.

## Writing an invalid fixture

```json
{
  "description": "the reference code is uppercase",
  "expect": { "path": "/requestId", "keyword": "pattern" },
  "data": { "requestId": "7f3k-92qd", "…": "…" }
}
```

- `path` is a JSON Pointer to the **field itself** (for a missing or unexpected field
  too, e.g. `/page` with keyword `required`). `""` means the whole value.
- `keyword` is the JSON Schema rule that should reject it (`pattern`, `required`,
  `enum`, `maxLength`, …).
- **Break one rule at that location.** ajv reports every rule that fails at a location,
  but opis stops at the first one, so a value that breaks two rules there (a date-only
  timestamp breaks both `format` and `pattern`) is only reliable with the rule opis
  checks first. The tests in both languages will tell you if they disagree.

## Running the contract suite

The suite takes only API addresses, so it works on any backend that implements the contract.
It sends real requests and checks every reply: the declared status, the declared headers
(`X-Request-Id` equals `meta.requestId`), the body against its schema (ajv), and no body on a
202; an unknown path or method must answer with an `ErrorEnvelope`. At the end it fails if a
status declared in `openapi.json` was never seen (except `/health`'s `default`, which no request can trigger).

| Setting | Meaning |
|---|---|
| `CHAPELCORE_CONTRACT_API_BASE` | The API's address, including its prefix, e.g. `http://127.0.0.1:8100` |
| `CHAPELCORE_CONTRACT_API_BASE_DOWN` | The address of a copy of that API whose database is unreachable, so `/health` can be seen answering 503 |

The suite **fails** when either is unset; it never skips quietly. For ChapelCore's own API,
`pnpm contract:suite` from the repository root starts the APIs and sets both;
`pnpm --filter @chapelcore/contract test:suite` runs only the Vitest part, against addresses
you give it.

## Running the tests

From the repository root:

```bash
pnpm --filter @chapelcore/contract test
```

```bash
composer --working-dir=libs/shared/contract test
```
