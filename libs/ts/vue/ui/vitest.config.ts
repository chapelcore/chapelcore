// vitest.config.ts — how the component library's tests run.
// Why: phase-2.md §9.3: the library has no Nuxt, so @vitejs/plugin-vue compiles its .vue
// files, and the components mount in jsdom (the DOM the apps' tests use).
// How it connects: `pnpm test` runs `vitest run`.
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [vue()],
  test: { include: ['test/**/*.test.ts'], environment: 'jsdom' },
});
