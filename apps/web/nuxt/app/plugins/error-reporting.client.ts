// error-reporting.client.ts — reports the web's unexpected errors to the API, silently.
// Why: phase-1.md §6.5 (E4): as in the admin, every error the site didn't expect gets a log
// entry on the server. The rules are the core's createErrorReporter(); this plugin only
// connects it to the page and to Nuxt. The web shows no notice, only error.vue for a fatal
// error, with its reference code.
// How it connects: `.client` makes Nuxt run it in the browser only (the web is prerendered,
// where there is no window). The web has no useApiClient(), so it makes its own client for
// the address from the build settings. Otherwise it is the admin's plugin: Nuxt's `vue:error`
// and `app:error` hooks (fatal errors, and any error before the app has finished starting),
// the page's own error events, and useFatalReport() for error.vue.
// Tested by test/nuxt/error-reporting*.test.ts.
import { ApiClient, createErrorReporter, type ReportOutcome } from '@chapelcore/core';
import { absoluteApiBase } from '~/utils/api-base';

export default defineNuxtPlugin((nuxtApp) => {
  const fatal = useFatalReport();

  const reporter = createErrorReporter({
    client: new ApiClient({
      baseUrl: absoluteApiBase(useRuntimeConfig().public.apiBase, window.location.origin),
    }),
    app: 'web',
    appVersion: buildInfo.version,
    target: window,
    now: () => new Date(),
    path: () => window.location.pathname,
    userAgent: window.navigator.userAgent,
  });

  // Neither hook waits for the report (Nuxt waits for `app:error` hooks while the app
  // starts); the same error from both hooks is one report.
  nuxtApp.hook('vue:error', (error) => {
    void reporter.report(error);
  });

  // Nuxt keeps showing the first fatal error until the page is cleared (`payload.error` is
  // set only when it is empty, sometimes just before these hooks run, sometimes just after),
  // so the error page gets that error's outcome. A later fatal error is still reported but
  // leaves it alone, and a report answered after its page was cleared doesn't replace the
  // next one's.
  let latest: Promise<ReportOutcome> | undefined;
  nuxtApp.hook('app:error', (error) => {
    const outcome = reporter.report(error);
    const onScreen = nuxtApp.payload.error;
    if (onScreen && onScreen !== error) {
      return;
    }
    latest = outcome;
    fatal.value = null;
    void outcome.then((answer) => {
      if (latest === outcome) {
        fatal.value = answer;
      }
    });
  });
});
