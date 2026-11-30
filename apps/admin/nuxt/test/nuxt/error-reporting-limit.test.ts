// error-reporting-limit.test.ts — the admin's notice once the page has sent 5 reports.
// Why: phase-1.md §6.5: over the limit the notice says the error was not reported, so
// nobody looks for a log entry that doesn't exist. The limit itself (5 per page load) is a
// core rule, tested in createErrorReporter()'s tests.
// How it connects: a file of its own, because each test file starts one app with one
// reporter: here it is fresh, and these tests use up its 5 reports. Only the browser's fetch
// is replaced, as in error-reporting.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REPORTS_PER_PAGE } from '@chapelcore/core';
import { useNuxtApp } from '#imports';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('error reporting in the admin, over the limit', () => {
  it('sends 5 reports, then the notice says the next error was not reported', async () => {
    const fakeFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(null, { status: 202, headers: { 'X-Request-Id': '7F3K-92QD' } }),
      ),
    );
    vi.stubGlobal('fetch', fakeFetch);

    for (let n = 1; n <= REPORTS_PER_PAGE; n += 1) {
      await useNuxtApp().callHook('vue:error', new Error(`Error ${String(n)}`), null, '');
    }
    await vi.waitFor(() => {
      expect(fakeFetch).toHaveBeenCalledTimes(REPORTS_PER_PAGE);
    });
    expect(useErrorNotice().value).toEqual({ status: 'sent', requestId: '7F3K-92QD' });

    await useNuxtApp().callHook('vue:error', new Error('One too many'), null, '');
    await vi.waitFor(() => {
      expect(useErrorNotice().value).toEqual({ status: 'limit' });
    });
    expect(fakeFetch).toHaveBeenCalledTimes(REPORTS_PER_PAGE);
  });
});
