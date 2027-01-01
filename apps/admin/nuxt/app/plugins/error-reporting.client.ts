// error-reporting.client.ts — reports the admin's unexpected errors to the API.
// Why: phase-1.md §6.5 (E4): every error the admin didn't expect gets a log entry on the
// server and a reference code on screen. The rules (at most 5 per page, each error once, a
// failed report never reported) are the core's createErrorReporter(); this plugin only
// connects it to the page and to Nuxt.
// How it connects: `.client` makes Nuxt run it in the browser only (the admin never runs on
// a server anyway, but the web's copy depends on it). It hands the reporter Nuxt's
// `vue:error` hook (errors in components) and `app:error` hook (fatal errors, and any error
// before the app has finished starting, which Nuxt shows with app/error.vue); errors outside
// Vue come from the page's `error` and `unhandledrejection` events, which the reporter
// listens to on `window`. In development Vue throws a component's error again after the
// hook, so the console shows "Uncaught Error" and the page's `error` event sees it too; the
// reporter treats that as a repeat, so it is still one report. Each new error's outcome goes
// to useErrorNotice() for the notice in pages/index.vue, and a fatal error's to useFatalReport() for
// error.vue. Tested by test/nuxt/error-reporting*.test.ts.
import { createErrorReporter, type ReportOutcome } from '@chapelcore/core';

export default defineNuxtPlugin((nuxtApp) => {
  const notice = useErrorNotice();
  const fatal = useFatalReport();

  const reporter = createErrorReporter({
    client: useApiClient(),
    app: 'admin',
    appVersion: buildInfo.version,
    target: window,
    now: () => new Date(),
    path: () => window.location.pathname,
    userAgent: window.navigator.userAgent,
    onReport: (outcome) => {
      notice.value = outcome;
    },
  });

  // Neither hook waits for the report: Nuxt waits for its `app:error` hooks while the app
  // starts, and the API may take up to 10 s to answer. A fatal error arrives as a NuxtError,
  // which keeps the original's message and stack, so the same error from both hooks is one
  // report (the reporter's repeat rule).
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
