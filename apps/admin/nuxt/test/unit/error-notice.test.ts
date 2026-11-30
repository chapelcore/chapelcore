// error-notice.test.ts — what the admin's error notice says for each report outcome.
// Why: phase-1.md §6.5: after an unexpected error the admin shows "Something went wrong."
// with the reference code when the API sent one, and says when the error could not be
// reported or was over the page's limit, so whoever sees it knows whether there is a log
// entry to look for.
// How it connects: tests app/utils/error-notice.ts (checkpoint 4); app.vue shows what it
// returns, for the outcome the error-reporting plugin keeps in useErrorNotice().
import { describe, expect, it } from 'vitest';
import { noticeText } from '../../app/utils/error-notice';

describe('noticeText()', () => {
  it('gives the reference code when the report was sent with one', () => {
    expect(noticeText({ status: 'sent', requestId: '7F3K-92QD' })).toBe(
      'Something went wrong. Reference: 7F3K-92QD',
    );
  });

  it('says only that something went wrong when the API sent no reference code', () => {
    expect(noticeText({ status: 'sent', requestId: null })).toBe('Something went wrong.');
  });

  it('says when the error could not be reported', () => {
    expect(noticeText({ status: 'not-sent' })).toBe(
      'Something went wrong. (It could not be reported.)',
    );
  });

  it('says when the page has had too many errors to report this one', () => {
    expect(noticeText({ status: 'limit' })).toBe(
      'Something went wrong. (Not reported: too many errors on this page.)',
    );
  });

  it('gives no notice before any error', () => {
    expect(noticeText(null)).toBeNull();
  });
});
