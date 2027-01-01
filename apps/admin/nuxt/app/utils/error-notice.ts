// error-notice.ts — what the admin's error notice says for each report outcome.
// Why: phase-1.md §6.5: after an unexpected error the admin says "Something went wrong.", with
// the reference code when the API sent one, or why there is no log entry to look for: the
// report could not be sent, or the page is over its limit.
// How it connects: pages/index.vue shows noticeText() of useErrorNotice(), which the error-reporting
// plugin sets. Plain TypeScript, no Nuxt auto-imports. Tested by test/unit/error-notice.test.ts.
import type { ReportOutcome } from '@chapelcore/core';

/** The notice for an outcome, or `null` (no notice) before the first error. */
export function noticeText(outcome: ReportOutcome | null): string | null {
  if (outcome === null) {
    return null;
  }
  switch (outcome.status) {
    case 'sent':
      return outcome.requestId === null
        ? 'Something went wrong.'
        : `Something went wrong. Reference: ${outcome.requestId}`;
    case 'not-sent':
      return 'Something went wrong. (It could not be reported.)';
    case 'limit':
      return 'Something went wrong. (Not reported: too many errors on this page.)';
  }
}
