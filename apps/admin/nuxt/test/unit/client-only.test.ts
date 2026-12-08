// client-only.test.ts — the error-reporting plugin runs only in the browser.
// Why: phase-1.md §6.5: the plugin uses the page's window, location and navigator. Nuxt runs
// a plugin only in the browser when its file name ends in `.client.ts`; the component tests
// run in a browser-like environment, so they can't tell.
// How it connects: checks the file name of app/plugins/error-reporting.client.ts.
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the plugins', () => {
  it('has the error-reporting plugin, browser-only', () => {
    const plugins = readdirSync(new URL('../../app/plugins/', import.meta.url));
    expect(plugins.filter((name) => name.startsWith('error-reporting'))).toEqual([
      'error-reporting.client.ts',
    ]);
  });
});
