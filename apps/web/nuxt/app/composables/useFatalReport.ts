// useFatalReport.ts — what became of the report of the fatal error on screen.
// Why: phase-1.md §6.5: error.vue gives the reference code of the error it shows, once the
// API has answered, and never another error's.
// How it connects: the error-reporting plugin clears it when Nuxt's `app:error` hook brings
// the fatal error that goes on screen, and sets it when that error's report is answered;
// app/error.vue reads it.
import type { ReportOutcome } from '@chapelcore/core';

export const useFatalReport = () => useState<ReportOutcome | null>('fatal-report', () => null);
