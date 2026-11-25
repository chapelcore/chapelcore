// error-reporting-shown.test.ts — the error page keeps the code of the error it shows.
// Why: phase-1.md §6.5: Nuxt keeps showing the first fatal error until the page is cleared,
// so error.vue must give that error's reference code, not a later one's, or it would point
// to the wrong log entry.
// How it connects: calls Nuxt's own showError(), which runs the `app:error` hooks and then
// puts the error on screen, with the real plugin (app/plugins/error-reporting.client.ts) and
// only the browser's fetch replaced. A file of its own: each file's one reporter sends at
// most 5 reports.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { clearError, createError, showError } from '#imports';

function acceptedAs(requestId: string): Response {
  return new Response(null, { status: 202, headers: { 'X-Request-Id': requestId } });
}

afterEach(async () => {
  await clearError();
  vi.unstubAllGlobals();
});

describe('the error page on screen in the admin', () => {
  it("keeps the first fatal error's reference code until the page is cleared", async () => {
    const fakeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(acceptedAs('AAAA-1111'))
      .mockResolvedValueOnce(acceptedAs('EEEE-5555'));
    vi.stubGlobal('fetch', fakeFetch);

    showError(createError(new Error('Shown broke')));
    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'sent', requestId: 'AAAA-1111' });
    });

    // a second fatal error while the first is on screen: reported, but the page keeps its code
    showError(createError(new Error('Hidden broke')));
    await vi.waitFor(() => {
      expect(fakeFetch).toHaveBeenCalledTimes(2);
    });
    await flushPromises();
    expect(useFatalReport().value).toEqual({ status: 'sent', requestId: 'AAAA-1111' });
  });
});
