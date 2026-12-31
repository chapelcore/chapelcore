// useErrorNotice.ts — what became of the admin's latest unexpected error, for its notice.
// Why: phase-1.md §6.5: the admin tells whoever sees an error its reference code, or that it
// could not be reported, or that the page is over its limit.
// How it connects: the error-reporting plugin sets it from the reporter's onReport callback
// (each new error once, the limit once); pages/index.vue shows noticeText() of it. `null` until the
// first error.
import type { ReportOutcome } from '@chapelcore/core';

export const useErrorNotice = () => useState<ReportOutcome | null>('error-notice', () => null);
