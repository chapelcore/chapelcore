// vitest.config.ts — which tests `pnpm test` runs in the contract package.
// Why: Vitest's default would also pick up suite/api.suite.test.ts, which needs a running API.
// `pnpm test` must stay offline (the test-js job has no PHP or MariaDB), so it runs only the
// self-tests in tests/ts/.
// How it connects: used by the `test` script; the suite has its own config, vitest.suite.config.ts.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/ts/**/*.test.ts'],
  },
});
