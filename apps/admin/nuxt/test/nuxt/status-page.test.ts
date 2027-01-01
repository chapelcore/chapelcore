// status-page.test.ts — the admin's status page.
// Why: phase-1.md §6.5: the page shows the API's health in words: a summary in one
// `role="status"` region (so a screen reader announces each new result, and only that), each
// check in the API's order, both versions, and the API address it uses; "Check again" repeats
// the call and nothing polls. Marks (✓ ! ✕) are hidden from screen readers.
// phase-2.md §6.5: three cards, each status word a badge in the tone for its status, the
// component library's buttons. jsdom applies no styles, so the colors, the notice's background
// and the drawn marks are checked by e2e/tests/accessibility.spec.ts.
// How it connects: mounts app/pages/index.vue in Vitest's `nuxt` project (@nuxt/test-utils, jsdom)
// with useApiClient() replaced by a stub (E8); the client is tested against a real server in
// the core, and the real API is checked by the Playwright suite. The wording is tested in
// test/unit/health-view.test.ts, the error notice's in test/unit/error-notice.test.ts, and the
// plugin that reports the test button's errors in error-reporting.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import type {
  FetchError,
  FetchResult,
  HealthStatus,
  ResponseMeta,
  VersionInfo,
} from '@chapelcore/core';
import { useNuxtApp, useRuntimeConfig } from '#imports';
import versionFile from '../../../../../version.json';
import allOk from '../../../../../libs/shared/contract/fixtures/valid/health-status/all-ok.json';
import degraded from '../../../../../libs/shared/contract/fixtures/valid/health-status/degraded.json';
import downResponse from '../../../../../libs/shared/contract/fixtures/valid/health-response/down.json';
import { buildInfo } from '~/utils/build-info';
import StatusPage from '~/pages/index.vue';
import CcBadge from '@chapelcore/vue-ui/components/CcBadge.vue';
import CcCard from '@chapelcore/vue-ui/components/CcCard.vue';
import CcContainer from '@chapelcore/vue-ui/components/CcContainer.vue';

type Health = FetchResult<HealthStatus>;

const { getHealth } = vi.hoisted(() => ({
  getHealth: vi.fn<() => Promise<Health>>(),
}));
mockNuxtImport('useApiClient', () => () => ({ getHealth }));

const meta = downResponse.meta as ResponseMeta;
const sameVersion: VersionInfo = {
  version: versionFile.version,
  codename: versionFile.codename,
};

function answer(data: object, version: VersionInfo = sameVersion): Health {
  return { ok: true, data: { ...(data as HealthStatus), version }, meta };
}

function failed(error: Pick<FetchError, 'kind' | 'message'> & Partial<FetchError>): Health {
  return {
    ok: false,
    error: { status: null, code: null, fields: {}, requestId: null, ...error },
  };
}

/** A reply that arrives only when the test says so. */
function later() {
  let resolve!: (result: Health) => void;
  const promise = new Promise<Health>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function mountWith(result: Health) {
  getHealth.mockResolvedValueOnce(result);
  const page = await mountSuspended(StatusPage);
  await flushPromises();
  return page;
}

beforeEach(() => {
  getHealth.mockReset();
  useErrorNotice().value = null;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the admin status page', () => {
  it("is laid out in the component library's container, and leaves <main> to the shell", async () => {
    getHealth.mockReturnValueOnce(later().promise);
    const page = await mountSuspended(StatusPage);
    const container = page.findComponent(CcContainer).element as HTMLElement;
    expect(container.tagName).toBe('DIV');
    expect(container.classList).toContain('cc-container');
    expect(page.find('main').exists()).toBe(false);
  });

  it('shows its name, and says it is checking until the API answers', async () => {
    getHealth.mockReturnValueOnce(later().promise);
    const page = await mountSuspended(StatusPage);
    expect(page.get('h1').text()).toBe('ChapelCore Admin');
    expect(page.get('[role="status"]').text()).toBe('Checking the API…');
    // html() runs Vue Test Utils' formatter, which uses the overridden glob (phase-1.md §9)
    expect(page.html()).toMatch(/<h1[^>]*>ChapelCore Admin<\/h1>/);
  });

  it('says "All systems OK" and lists each check', async () => {
    const page = await mountWith(answer(allOk));
    expect(page.get('[role="status"]').text()).toContain('All systems OK');
    const checks = page.findAll('li').map((item) => item.text());
    expect(checks).toHaveLength(3);
    expect(checks[0]).toContain('database: OK');
    expect(checks[1]).toContain('scheduler: OK');
    expect(checks[2]).toContain('storage: OK');
  });

  it('says "Working, with warnings" with the check and its message', async () => {
    const page = await mountWith(answer(degraded));
    expect(page.get('[role="status"]').text()).toContain('Working, with warnings');
    const scheduler = page.findAll('li')[1]?.text() ?? '';
    expect(scheduler).toContain('scheduler: Warning');
    expect(scheduler).toContain('Scheduled tasks have not run recently');
  });

  it('says "The API reports a problem" with the database down', async () => {
    const page = await mountWith(answer(downResponse.data));
    expect(page.get('[role="status"]').text()).toContain('The API reports a problem');
    const database = page.findAll('li')[0]?.text() ?? '';
    expect(database).toContain('database: Down');
    expect(database).toContain('Database unavailable');
  });

  it("keeps the checks in the API's order", async () => {
    const page = await mountWith(answer({ ...degraded, checks: [...degraded.checks].reverse() }));
    const names = page.findAll('li').map((item) => item.text().split(':')[0]?.replace(/^\W+/, ''));
    expect(names).toEqual(['storage', 'scheduler', 'database']);
  });

  it('hides the marks from screen readers', async () => {
    const page = await mountWith(answer(degraded));
    const hidden = page.findAll('[aria-hidden="true"]').map((item) => item.text());
    // the summary's mark, then one per check
    expect(hidden).toEqual(['!', '✓', '!', '✓']);
  });

  it('announces only the summary', async () => {
    const page = await mountWith(answer(degraded));
    const live = page.findAll('[role="status"], [aria-live]');
    expect(live).toHaveLength(1);
    expect(live[0]?.text()).toBe('! Working, with warnings');
  });

  it('shows an unknown status neutrally', async () => {
    const page = await mountWith(answer({ ...allOk, status: 'maintenance' }));
    expect(page.get('[role="status"]').text()).toBe('Unknown status');
  });

  it('shows a check status it does not know neutrally, with no mark', async () => {
    const checks = [{ name: 'cache', status: 'paused', message: null }];
    const page = await mountWith(answer({ ...allOk, checks }));
    const cache = page.get('li');
    expect(cache.text()).toBe('cache: Unknown status');
    expect(cache.find('[aria-hidden]').exists()).toBe(false);
  });

  it('says "Can\'t reach the API" and what to check, with no checks listed', async () => {
    const page = await mountWith(
      failed({ kind: 'network', message: 'Could not reach the server.' }),
    );
    expect(page.get('[role="status"]').text()).toContain("Can't reach the API");
    expect(page.text()).toContain('Check that the API is running');
    expect(page.text()).not.toContain('Reference');
    expect(page.find('ul').exists()).toBe(false);
  });

  it('says "Can\'t reach the API" when the API takes too long', async () => {
    const page = await mountWith(
      failed({
        kind: 'timeout',
        message: 'The server took too long to answer.',
      }),
    );
    expect(page.get('[role="status"]').text()).toContain("Can't reach the API");
    expect(page.text()).toContain('The server took too long to answer.');
  });

  it("shows an API error's message and its reference code", async () => {
    const page = await mountWith(
      failed({
        kind: 'api',
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on our side.',
        requestId: '7F3K-92QD',
      }),
    );
    expect(page.get('[role="status"]').text()).toContain('The API sent an error');
    expect(page.text()).toContain('Something went wrong on our side.');
    expect(page.text()).toContain('Reference: 7F3K-92QD');
  });

  it('shows no reference line when the error had no reference code', async () => {
    const page = await mountWith(
      failed({
        kind: 'api',
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
        message: 'Down for maintenance.',
      }),
    );
    expect(page.text()).toContain('Down for maintenance.');
    expect(page.text()).not.toContain('Reference');
  });

  it('shows data that is not a HealthStatus as an unreadable reply', async () => {
    const page = await mountWith({
      ok: true,
      data: { status: 'ok' } as HealthStatus,
      meta,
    });
    expect(page.get('[role="status"]').text()).toContain('The API sent an error');
    expect(page.text()).toContain('The server sent a reply that could not be read.');
  });

  it("shows the admin's version, and the API's without a codename when it has none", async () => {
    const page = await mountWith(answer(allOk, { version: '0.1.0', codename: null }));
    const admin =
      buildInfo.codename === null
        ? `Admin version ${buildInfo.version}`
        : `Admin version ${buildInfo.version} (${buildInfo.codename})`;
    expect(buildInfo.version).toBe(versionFile.version);
    expect(page.text()).toContain(admin);
    expect(page.text()).toContain('API version 0.1.0');
    expect(page.text()).not.toMatch(/API version 0\.1\.0 \(/);
  });

  it("shows the API's codename when it has one", async () => {
    const page = await mountWith(answer(allOk, { version: '1.0.0', codename: 'Kootenai' }));
    expect(page.text()).toContain('API version 1.0.0 (Kootenai)');
  });

  it('says when the admin and the API are on different versions', async () => {
    const page = await mountWith(answer(allOk, { version: '9.9.9', codename: null }));
    expect(page.text()).toContain('The admin and the API are on different versions');
  });

  it('says nothing about versions when they match', async () => {
    const page = await mountWith(answer(allOk));
    expect(page.text()).not.toContain('different versions');
  });

  it('shows the API address it uses', async () => {
    const page = await mountWith(answer(allOk));
    expect(page.text()).toContain('API address: http://localhost:8000');
  });

  it('asks the API once and does not poll', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await mountWith(answer(allOk));
    vi.advanceTimersByTime(10 * 60_000);
    await flushPromises();
    expect(getHealth).toHaveBeenCalledOnce();
  });

  it('"Check again" asks the API again and shows the new answer', async () => {
    const page = await mountWith(answer(allOk));
    const region = page.get('[role="status"]').element;
    const reply = later();
    getHealth.mockReturnValueOnce(reply.promise);

    await page.get('button').trigger('click');
    expect(page.get('button').text()).toBe('Check again');
    expect(page.get('[role="status"]').text()).toBe('Checking the API…');

    reply.resolve(answer(downResponse.data));
    await flushPromises();
    expect(getHealth).toHaveBeenCalledTimes(2);
    expect(page.get('[role="status"]').text()).toContain('The API reports a problem');
    // the same region, so screen readers announce the change (it is never re-created)
    expect(page.get('[role="status"]').element).toBe(region);
  });

  it('"Check again" does not start a second call while one is running', async () => {
    getHealth.mockReturnValueOnce(later().promise);
    const page = await mountSuspended(StatusPage);
    // not `disabled`: keyboard focus stays on the button (a disabled one can't be clicked)
    expect(page.get('button').attributes('disabled')).toBeUndefined();
    await page.get('button').trigger('click');
    expect(getHealth).toHaveBeenCalledOnce();
    expect(page.get('[role="status"]').text()).toBe('Checking the API…');
  });

  it('is served under /admin/ and talks to the local API in tests', () => {
    const config = useRuntimeConfig();
    expect(config.app.baseURL).toBe('/admin/');
    expect(config.public.apiBase).toBe('http://localhost:8000');
  });
});

describe('the error notice and the test button', () => {
  it('has an empty notice until an error happens', async () => {
    const page = await mountWith(answer(allOk));
    expect(page.get('[role="alert"]').text()).toBe('');
  });

  it("shows the error's outcome in the same notice each time", async () => {
    const page = await mountWith(answer(allOk));
    const notice = page.get('[role="alert"]').element;

    useErrorNotice().value = { status: 'sent', requestId: '7F3K-92QD' };
    await flushPromises();
    expect(page.get('[role="alert"]').text()).toBe('Something went wrong. Reference: 7F3K-92QD');

    useErrorNotice().value = { status: 'limit' };
    await flushPromises();
    expect(page.get('[role="alert"]').text()).toBe(
      'Something went wrong. (Not reported: too many errors on this page.)',
    );
    // never re-created, so a screen reader announces each new notice
    expect(page.get('[role="alert"]').element).toBe(notice);
  });

  it('"Test error reporting" throws a new test error on each click', async () => {
    // the errors go to the real plugin, which reports them: answer it without a network
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 202 }))),
    );
    // Vue logs each error it hands on; keep the test output readable (in development Vue
    // also throws it again, so jsdom still prints it, and the reporter's page listener sees
    // it once more and treats it as a repeat)
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const thrown: unknown[] = [];
    const stopListening = useNuxtApp().hook('vue:error', (error) => {
      thrown.push(error);
    });
    try {
      const page = await mountWith(answer(allOk));
      const button = page.findAll('button').find((b) => b.text() === 'Test error reporting');
      expect(button?.attributes('type')).toBe('button');

      await button?.trigger('click');
      await button?.trigger('click');
      // wait for both reports, so their notice can't land in a later test
      await vi.waitFor(() => {
        expect(useErrorNotice().value).not.toBeNull();
      });

      expect(thrown.map((error) => (error as Error).message)).toEqual([
        'Test error 1',
        'Test error 2',
      ]);
      expect(thrown[0]).toBeInstanceOf(Error);
    } finally {
      stopListening();
    }
  });
});

/** Each badge's words and tone, top to bottom: the summary's, then one per check. */
function badges(page: Awaited<ReturnType<typeof mountWith>>) {
  return page.findAllComponents(CcBadge).map((badge) => [
    badge.text(),
    badge
      .classes()
      .find((name) => name.startsWith('cc-badge--'))
      ?.replace('cc-badge--', ''),
  ]);
}

describe('the look of the status page', () => {
  it('has three untitled cards: the status, the versions and address, the error report', async () => {
    const page = await mountWith(answer(allOk));
    const cards = page.findAllComponents(CcCard);
    expect(cards).toHaveLength(3);
    const [status, about, report] = cards;
    expect(status?.find('[role="status"]').exists()).toBe(true);
    expect(status?.findAll('li')).toHaveLength(3);
    expect(status?.get('button').text()).toBe('Check again');
    expect(about?.text()).toContain('Admin version');
    expect(about?.text()).toContain('API version');
    expect(about?.text()).toContain('API address:');
    expect(report?.find('[role="alert"]').exists()).toBe(true);
    expect(report?.get('button').text()).toBe('Test error reporting');
    // A card's title would be words the page didn't have.
    expect(page.find('h2').exists()).toBe(false);
  });

  it.each([
    [
      'all systems OK',
      answer(allOk),
      [
        ['✓ All systems OK', 'forest'],
        ['OK', 'forest'],
        ['OK', 'forest'],
        ['OK', 'forest'],
      ],
    ],
    [
      'a warning',
      answer(degraded),
      [
        ['! Working, with warnings', 'gold'],
        ['OK', 'forest'],
        ['Warning', 'gold'],
        ['OK', 'forest'],
      ],
    ],
    [
      'something down',
      answer(downResponse.data),
      [
        ['✕ The API reports a problem', 'danger'],
        ['Down', 'danger'],
        ['OK', 'forest'],
        ['OK', 'forest'],
      ],
    ],
    [
      'statuses it does not know',
      answer({
        ...allOk,
        status: 'maintenance',
        checks: [{ name: 'cache', status: 'paused', message: null }],
      }),
      [
        ['Unknown status', 'teal'],
        ['Unknown status', 'teal'],
      ],
    ],
    [
      'an unreachable API',
      failed({ kind: 'network', message: 'Could not reach the server.' }),
      [["✕ Can't reach the API", 'danger']],
    ],
  ])('shows each status word as a badge in its tone: %s', async (_case, result, expected) => {
    expect(badges(await mountWith(result))).toEqual(expected);
  });

  it('shows "Checking the API…" in a neutral badge', async () => {
    getHealth.mockReturnValueOnce(later().promise);
    const page = await mountSuspended(StatusPage);
    expect(badges(page)).toEqual([['Checking the API…', 'teal']]);
  });

  it('names each mark for the stylesheet that draws it', async () => {
    const page = await mountWith(answer(degraded));
    const marks = page.findAll('[aria-hidden="true"]');
    expect(marks.map((mark) => mark.attributes('data-mark'))).toEqual(['!', '✓', '!', '✓']);
  });

  it('uses the library\'s buttons, with "Check again" as the main one', async () => {
    const page = await mountWith(answer(allOk));
    expect(page.findAll('button').map((button) => button.classes())).toEqual([
      ['cc-button', 'cc-button--primary'],
      ['cc-button', 'cc-button--secondary'],
    ]);
  });
});
