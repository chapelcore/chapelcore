// vitest.suite.config.ts — runs only the contract suite, against a live API.
// Why: the suite sends real requests and must run on its own, after the API is up, with a
// timeout generous enough for a cold `php -S`.
// How it connects: used by the `test:suite` script, which `e2e/stack/run-contract.mjs`
// calls once per route layout with the two API addresses in the environment.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['suite/**/*.test.ts'],
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
