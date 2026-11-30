// error-reporting.test.ts — the web reports its unexpected errors to the API, silently.
// Why: phase-1.md §6.5 (E4): as in the admin, a client-only plugin hands Vue's errors
// (`vue:error`), fatal errors (`app:error`) and errors outside Vue (the page's `error` event)
// to the core's createErrorReporter(). A fatal error arrives wrapped in a NuxtError, which has
// the original's message and stack, so the same error from both hooks is one report. The web
// shows no notice; only its error page uses the outcome, to give the reference code.
// How it connects: the plugin (app/plugins/error-reporting.client.ts) runs when Vitest's
// `nuxt` project starts the app, with a real ApiClient for the local API; only the browser's
// fetch is replaced. The reporter's rules are tested in the core. One app runs per test file
// and the reporter sends at most 5 reports per page, so this file sends at most 5, each from a
// different error (afterAll checks). The error page's outcome is in
// error-reporting-fatal.test.ts. jsdom never fires `unhandledrejection`; the core's tests and
// 1.8's Playwright suite cover it.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ClientErrorReport, REPORTS_PER_PAGE } from '@chapelcore/core';
import { flushPromises } from '@vue/test-utils';
import { createError, useNuxtApp } from '#imports';
import versionFile from '../../../../../version.json';

const REPORTS = 'http://localhost:8000/diagnostics/client-errors';

const fakeFetch = vi.fn<typeof fetch>();
/** Reports sent by this whole file: the page's one reporter counts them all. */
let sentInFile = 0;

/** The API's answer to a report: 202, no body, the reference code in the header. */
function accepted(): Promise<Response> {
  sentInFile += 1;
  return Promise.resolve(
    new Response(null, { status: 202, headers: { 'X-Request-Id': '7F3K-92QD' } }),
  );
}

/** Each report sent, as the API received it. */
function sentReports(): ClientErrorReport[] {
  return fakeFetch.mock.calls.map(([url, init]) => {
    expect(url).toBe(REPORTS);
    return JSON.parse(init?.body as string) as ClientErrorReport;
  });
}

beforeEach(() => {
  fakeFetch.mockReset();
  fakeFetch.mockImplementation(accepted);
  vi.stubGlobal('fetch', fakeFetch);
  useFatalReport().value = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(() => {
  // a sixth report would be over the limit and silently change what a test sees
  expect(sentInFile).toBeLessThanOrEqual(REPORTS_PER_PAGE);
});

describe('error reporting in the web', () => {
  it("reports a Vue error as the web's, with its version, path and browser", async () => {
    const error = new Error('Vue broke');
    await useNuxtApp().callHook('vue:error', error, null, 'render function');

    await vi.waitFor(() => {
      expect(fakeFetch).toHaveBeenCalledOnce();
    });
    const [report] = sentReports();
    expect(report).toMatchObject({
      app: 'web',
      appVersion: versionFile.version,
      path: window.location.pathname,
      message: 'Error: Vue broke',
      userAgent: window.navigator.userAgent,
    });
    // not a fatal error: the error page's outcome is left alone
    await flushPromises();
    expect(useFatalReport().value).toBeNull();

    // a repeat is not sent again
    await useNuxtApp().callHook('vue:error', error, null, 'render function');
    await flushPromises();
    expect(fakeFetch).toHaveBeenCalledOnce();
  });

  it('reports a fatal error once when Vue reported it first, even with a cause of its own', async () => {
    const error = new Error('Setup broke', { cause: new TypeError('Inner failure') });
    await useNuxtApp().callHook('vue:error', error, null, 'setup function');
    await useNuxtApp().callHook('app:error', createError(error));

    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'sent', requestId: '7F3K-92QD' });
    });
    expect(sentReports().map((report) => report.message)).toEqual(['Error: Setup broke']);
  });

  it('reports a fatal error that was made from a message', async () => {
    await useNuxtApp().callHook(
      'app:error',
      createError({ statusCode: 500, message: 'Page data missing', fatal: true }),
    );

    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'sent', requestId: '7F3K-92QD' });
    });
    const [report] = sentReports();
    expect(report?.message).toContain('Page data missing');
  });

  it('reports an error thrown outside Vue', async () => {
    const error = new Error('Timer broke');
    window.dispatchEvent(new ErrorEvent('error', { error, message: error.message }));

    await vi.waitFor(() => {
      expect(fakeFetch).toHaveBeenCalledOnce();
    });
    expect(sentReports()[0]?.message).toBe('Error: Timer broke');
  });

  it('keeps "not sent" for the error page when the report fails', async () => {
    fakeFetch.mockRejectedValue(new TypeError('Failed to fetch'));
    await useNuxtApp().callHook('app:error', createError(new Error('Offline broke')));

    await vi.waitFor(() => {
      expect(useFatalReport().value).toEqual({ status: 'not-sent' });
    });
    expect(fakeFetch).toHaveBeenCalledOnce();
  });
});
