// useColorScheme.test.ts — the color scheme composable.
// Why: phase-2.md §6.3: the choice is remembered, sets `data-theme` on <html>, and nothing
// touches the window before a component mounts.
// How it connects: imports src/composables/useColorScheme.ts afresh in each test, because the
// choice is shared by the whole page, with a stubbed localStorage and matchMedia. The test
// without a window is useColorScheme.server.test.ts.
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createSSRApp, defineComponent, h, nextTick, type VNode } from 'vue';
import { renderToString } from 'vue/server-renderer';
import type { ColorScheme } from '../src/composables/useColorScheme';

enableAutoUnmount(afterEach);

const KEY = 'chapelcore-color-scheme';

// Each test imports the module again, so it removes the listeners earlier copies added.
const listeners: EventListenerOrEventListenerObject[] = [];
const listen = window.addEventListener.bind(window);

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, options) => {
    if (type === 'storage') listeners.push(listener);
    listen(type, listener, options);
  });
});

afterEach(() => {
  for (const listener of listeners.splice(0)) window.removeEventListener('storage', listener);
  document.documentElement.removeAttribute('data-theme');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A localStorage holding `stored` under the key, or nothing. */
function stubStorage(stored?: string) {
  const items = new Map<string, string>(stored === undefined ? [] : [[KEY, stored]]);
  const storage = {
    getItem: vi.fn((key: string) => items.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void items.set(key, value)),
  };
  vi.stubGlobal('localStorage', storage);
  return { ...storage, items };
}

const theme = () => document.documentElement.getAttribute('data-theme');

const load = async () => (await import('../src/composables/useColorScheme')).useColorScheme;

const component = (setup: () => () => VNode) => defineComponent({ setup });
const mountSetup = (setup: () => () => VNode) => mount(component(setup));

/** Mounts a component that uses the composable, and hands back what it got. */
function use(useColorScheme: Awaited<ReturnType<typeof load>>) {
  let used!: ReturnType<typeof useColorScheme>;
  const wrapper = mountSetup(() => {
    used = useColorScheme();
    return () => h('p', used.scheme.value);
  });
  return { scheme: used.scheme, wrapper };
}

/** What the browser sends a page when another tab changes storage. */
function storageEvent(key: string | null) {
  window.dispatchEvent(new StorageEvent('storage', { key }));
}

describe('useColorScheme', () => {
  it('follows the system when nothing is stored', async () => {
    const storage = stubStorage();
    const { scheme } = use(await load());
    expect(scheme.value).toBe('system');
    expect(theme()).toBeNull();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it.each(['light', 'dark'] as const)('applies a stored %s once mounted', async (stored) => {
    const storage = stubStorage(stored);
    const useColorScheme = await load();
    const seen: ColorScheme[] = [];
    mountSetup(() => {
      const { scheme } = useColorScheme();
      // Nothing is read before mounting.
      expect(storage.getItem).not.toHaveBeenCalled();
      expect(theme()).toBeNull();
      return () => {
        seen.push(scheme.value);
        return h('p');
      };
    });
    await nextTick();
    expect(seen).toEqual(['system', stored]);
    expect(theme()).toBe(stored);
  });

  it.each(['', 'Dark', 'auto', 'null', ' dark'])(
    'treats a stored %j as system and leaves it there',
    async (stored) => {
      const storage = stubStorage(stored);
      document.documentElement.setAttribute('data-theme', 'dark');
      const { scheme } = use(await load());
      expect(scheme.value).toBe('system');
      expect(theme()).toBeNull();
      expect(storage.setItem).not.toHaveBeenCalled();
    },
  );

  it('saves each choice and sets data-theme, which system removes', async () => {
    const storage = stubStorage();
    const { scheme } = use(await load());
    for (const [choice, attribute] of [
      ['dark', 'dark'],
      ['light', 'light'],
      ['system', null],
    ] as const) {
      scheme.value = choice;
      expect(scheme.value).toBe(choice);
      expect(theme()).toBe(attribute);
      expect(storage.items.get(KEY)).toBe(choice);
    }
  });

  it('leaves the system setting to the CSS', async () => {
    stubStorage();
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', matchMedia);
    const { scheme } = use(await load());
    expect(scheme.value).toBe('system');
    expect(theme()).toBeNull();
    expect(matchMedia).not.toHaveBeenCalled();
  });

  it('works for the page when the browser blocks storage', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const useColorScheme = await load();
    const { scheme } = use(useColorScheme);
    expect(scheme.value).toBe('system');
    scheme.value = 'dark';
    expect(theme()).toBe('dark');
    // A component that mounts later keeps the choice.
    expect(use(useColorScheme).scheme.value).toBe('dark');
    expect(theme()).toBe('dark');
  });

  it('keeps a choice made before anything has mounted, with storage blocked', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const useColorScheme = await load();
    let used!: ReturnType<typeof useColorScheme>;
    mountSetup(() => {
      used = useColorScheme();
      used.scheme.value = 'dark';
      return () => h('p');
    });
    expect(used.scheme.value).toBe('dark');
    expect(theme()).toBe('dark');
  });

  it('keeps the choice when storage is full', async () => {
    const storage = stubStorage('light');
    storage.setItem.mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const useColorScheme = await load();
    const { scheme } = use(useColorScheme);
    scheme.value = 'dark';
    expect(scheme.value).toBe('dark');
    expect(theme()).toBe('dark');
    // Storage still says light; it isn't read again.
    expect(use(useColorScheme).scheme.value).toBe('dark');
  });

  it('is one choice for every use', async () => {
    const storage = stubStorage();
    const useColorScheme = await load();
    const first = use(useColorScheme);
    const second = use(useColorScheme);
    first.scheme.value = 'dark';
    await nextTick();
    expect(second.wrapper.text()).toBe('dark');
    // Outlives the component that made it.
    first.wrapper.unmount();
    second.scheme.value = 'light';
    expect(theme()).toBe('light');
    expect(storage.getItem).toHaveBeenCalledTimes(1);
    expect(listeners).toHaveLength(1);
  });

  it('follows a change made in another tab', async () => {
    const storage = stubStorage();
    const { scheme } = use(await load());
    storage.items.set(KEY, 'dark');
    storageEvent(KEY);
    expect(scheme.value).toBe('dark');
    expect(theme()).toBe('dark');
    storage.items.set(KEY, 'light');
    storageEvent('something-else');
    expect(scheme.value).toBe('dark');
    // Clearing sessionStorage sends no key too, and leaves the stored choice.
    storage.items.set(KEY, 'dark');
    storageEvent(null);
    expect(scheme.value).toBe('dark');
    // Another tab removed the choice, then one cleared all of storage.
    storage.items.delete(KEY);
    storageEvent(KEY);
    expect(scheme.value).toBe('system');
    expect(theme()).toBeNull();
    scheme.value = 'light';
    storage.items.clear();
    storageEvent(null);
    expect(scheme.value).toBe('system');
    // Only the choice made here was saved: the other tab saves its own.
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });

  it('hydrates a part of the page that is reached after another use has mounted', async () => {
    stubStorage('dark');
    const useColorScheme = await load();
    const Part = component(() => {
      const { scheme } = useColorScheme();
      return () => h('p', { class: scheme.value }, scheme.value);
    });
    const container = document.createElement('div');
    container.innerHTML = await renderToString(createSSRApp(Part));
    use(useColorScheme);

    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    const app = createSSRApp(Part);
    app.mount(container);
    onTestFinished(() => {
      app.unmount();
    });
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    await nextTick();
    expect(container.innerHTML).toBe('<p class="dark">dark</p>');
  });
});
