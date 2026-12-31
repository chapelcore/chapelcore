// error-page.test.ts — the admin's own page for fatal errors.
// Why: phase-1.md §6.5: when Nuxt can't show the page it shows app/error.vue instead (Nuxt's
// default error pages bring colors of their own, E6). It shows the reference code once the
// report was sent with one, so the person who saw it can quote it, and a way back.
// How it connects: mounts app/error.vue in Vitest's `nuxt` project with the outcome the
// error-reporting plugin keeps in useFatalReport() set by the test.
import { beforeEach, describe, expect, it } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import type { ReportOutcome } from '@chapelcore/core';
import { createError } from '#imports';
import ErrorPage from '~/error.vue';

function mountPage() {
  return mountSuspended(ErrorPage, { props: { error: createError({ status: 500 }) } });
}

beforeEach(() => {
  useFatalReport().value = null;
});

describe('the admin error page', () => {
  it("is laid out in the component library's container, as its own <main>", async () => {
    const page = await mountPage();
    expect(page.get('main').classes()).toContain('cc-container');
  });

  it('says something went wrong and gives the reference code', async () => {
    useFatalReport().value = { status: 'sent', requestId: '7F3K-92QD' };
    const page = await mountPage();
    expect(page.get('h1').text()).toBe('Something went wrong');
    expect(page.text()).toContain('Reference: 7F3K-92QD');
  });

  it.each<[string, ReportOutcome | null]>([
    ['before the report is answered', null],
    ['when the API sent no reference code', { status: 'sent', requestId: null }],
    ['when the report was not sent', { status: 'not-sent' }],
    ['over the limit', { status: 'limit' }],
  ])('gives no reference %s', async (_when, outcome) => {
    useFatalReport().value = outcome;
    const page = await mountPage();
    expect(page.get('h1').text()).toBe('Something went wrong');
    expect(page.text()).not.toContain('Reference');
  });

  it('shows the reference code when the answer arrives after the page', async () => {
    const page = await mountPage();
    useFatalReport().value = { status: 'sent', requestId: '7F3K-92QD' };
    await flushPromises();
    expect(page.text()).toContain('Reference: 7F3K-92QD');
  });

  it("links back to the admin's start page", async () => {
    const page = await mountPage();
    expect(page.get('a').attributes('href')).toBe('/admin/');
  });
});
