// error-reporting-fatal.test.ts — what the admin's error page learns about a fatal error.
// Why: phase-1.md §6.5: error.vue gives the reference code of the fatal error it shows, so it
// must never show an earlier error's code, and Nuxt waits for its `app:error` hooks while the
// app starts, so the plugin must not make the error page wait for the API.
// How it connects: like error-reporting.test.ts, it runs the real plugin
// (app/plugins/error-reporting.client.ts) with only the browser's fetch replaced, in a file of
// its own because each file's one reporter sends at most 5 reports (this file sends 5).
// Nuxt doesn't wait for `vue:error` hooks, so only `app:error` is checked for waiting. The
// error page that stays on screen is in error-reporting-shown.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { createError, useNuxtApp } from '#imports';

/** A reply that arrives only when the test says so. */
function later() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function acceptedAs(requestId: string): Response {
  return new Response(null, { status: 202, headers: { 'X-Request-Id': requestId } });
}

const fakeFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  fakeFetch.mockReset();
  vi.stubGlobal('fetch', fakeFetch);
  useFatalReport().value = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fatal errors in the admin', () => {
  it('does not make Nuxt wait for the report', async () => {
    // the API never answers: a hook that waited would time the test out
    fakeFetch.mockReturnValue(new Promise<Response>(() => undefined));
    await useNuxtApp().callHook('app:error', createError(new Error('Boot broke')));
    expect(fakeFetch).toHaveBeenCalledOnce();
  });

  it("shows the next fatal error's reference code once the error page is cleared", async () => {
    const first = later();
    const second = later();
    fakeFetch.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    await useNuxtApp().callHook('app:error', createError(new Error('First broke')));
    first.resolve(acceptedAs('AAAA-1111'));
    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'sent', requestId: 'AAAA-1111' });
    });

    // the test's hooks never put an error on screen (showError() would), so this is a second
    // fatal error after the first page was cleared: its code replaces the first one's
    await useNuxtApp().callHook('app:error', createError(new Error('Second broke')));
    expect(useFatalReport().value).toBeNull();
    second.resolve(acceptedAs('BBBB-2222'));
    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'sent', requestId: 'BBBB-2222' });
    });
  });

  it("never lets a slow answer to a cleared fatal error replace the next one's", async () => {
    const slow = later();
    fakeFetch
      .mockReturnValueOnce(slow.promise)
      .mockReturnValueOnce(Promise.resolve(acceptedAs('DDDD-4444')));

    await useNuxtApp().callHook('app:error', createError(new Error('Slow broke')));
    await useNuxtApp().callHook('app:error', createError(new Error('Fast broke')));
    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'sent', requestId: 'DDDD-4444' });
    });

    slow.resolve(acceptedAs('CCCC-3333'));
    await flushPromises();
    expect(useFatalReport().value).toEqual({ status: 'sent', requestId: 'DDDD-4444' });
  });
});
