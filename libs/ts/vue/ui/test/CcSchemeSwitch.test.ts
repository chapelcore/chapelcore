// CcSchemeSwitch.test.ts — the System / Light / Dark switch.
// Why: phase-2.md §6.3: three radio buttons in a fieldset with a legend, whose checked state
// follows useColorScheme().
// How it connects: mounts src/components/CcSchemeSwitch.vue with @vue/test-utils and a stubbed
// localStorage, importing it afresh in each test; the hydration test starts from the server
// renderer's HTML.
import { enableAutoUnmount, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { createSSRApp, defineComponent, h, nextTick, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';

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
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubStorage(stored?: string) {
  const items = new Map<string, string>(stored === undefined ? [] : [[KEY, stored]]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  });
  return items;
}

/** The component, imported afresh together with the composable it uses. */
const load = async () =>
  ((await import('../src/components/CcSchemeSwitch.vue')) as { default: Component }).default;

const radios = (wrapper: Pick<VueWrapper, 'findAll'>) =>
  wrapper.findAll<HTMLInputElement>('input[type="radio"]');
const checked = (wrapper: Pick<VueWrapper, 'findAll'>) =>
  radios(wrapper)
    .filter((radio) => radio.element.checked)
    .map((radio) => radio.element.value);
const theme = () => document.documentElement.getAttribute('data-theme');

function at<T>(list: T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`Nothing at ${index}`);
  return item;
}

describe('CcSchemeSwitch', () => {
  it('is three labeled radio buttons in a fieldset with a legend', async () => {
    stubStorage();
    const wrapper = mount(await load(), { attachTo: document.body });
    const fieldset = wrapper.element as Element;
    expect(fieldset.tagName).toBe('FIELDSET');
    expect(wrapper.classes()).toEqual(['cc-scheme-switch']);
    expect(fieldset.firstElementChild?.tagName).toBe('LEGEND');
    expect(wrapper.get('legend').text()).toBe('Color scheme');
    expect(
      radios(wrapper).map((radio) => [
        radio.element.value,
        radio.element.labels?.[0]?.textContent.trim(),
      ]),
    ).toEqual([
      ['system', 'System'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ]);
  });

  it('is one group, so the keyboard moves through it as radio buttons', async () => {
    stubStorage();
    const wrapper = mount(await load());
    const names = new Set(radios(wrapper).map((radio) => radio.element.name));
    expect(names.size).toBe(1);
    expect([...names][0]).not.toBe('');
    // Nothing takes the browser's Tab and arrow keys away.
    expect(wrapper.findAll('[tabindex]')).toHaveLength(0);
  });

  it('keeps the browser from restoring an earlier choice over the stored one', async () => {
    stubStorage();
    const wrapper = mount(await load());
    for (const radio of radios(wrapper)) {
      expect(radio.attributes('autocomplete')).toBe('off');
    }
  });

  it('has System checked when nothing is stored', async () => {
    stubStorage();
    const wrapper = mount(await load());
    expect(checked(wrapper)).toEqual(['system']);
  });

  it('has the stored choice checked', async () => {
    stubStorage('dark');
    const wrapper = mount(await load());
    await nextTick();
    expect(checked(wrapper)).toEqual(['dark']);
    expect(theme()).toBe('dark');
  });

  it('saves and applies the choice clicked', async () => {
    const items = stubStorage();
    const wrapper = mount(await load(), { attachTo: document.body });
    for (const [index, value, attribute] of [
      [2, 'dark', 'dark'],
      [1, 'light', 'light'],
      [0, 'system', null],
    ] as const) {
      await at(radios(wrapper), index).setValue();
      expect(checked(wrapper)).toEqual([value]);
      expect(items.get(KEY)).toBe(value);
      expect(theme()).toBe(attribute);
    }
  });

  it('checks what another tab chose', async () => {
    const items = stubStorage();
    const wrapper = mount(await load());
    items.set(KEY, 'light');
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    await nextTick();
    expect(checked(wrapper)).toEqual(['light']);
  });

  it('keeps two switches on one page in step, each its own group', async () => {
    stubStorage();
    const CcSchemeSwitch = await load();
    // One app, as on a page: ids are unique within an app.
    const page = mount(
      defineComponent({ setup: () => () => h('div', [h(CcSchemeSwitch), h(CcSchemeSwitch)]) }),
      { attachTo: document.body },
    );
    const first = at(page.findAll('fieldset'), 0);
    const second = at(page.findAll('fieldset'), 1);
    expect(at(radios(first), 0).element.name).not.toBe(at(radios(second), 0).element.name);
    await at(radios(first), 2).setValue();
    expect(checked(first)).toEqual(['dark']);
    expect(checked(second)).toEqual(['dark']);
  });

  it('hydrates a prerendered switch without a mismatch, then shows the stored choice', async () => {
    stubStorage('dark');
    const CcSchemeSwitch = await load();
    const container = document.createElement('div');
    container.innerHTML = await renderToString(createSSRApp(CcSchemeSwitch));
    document.body.append(container);
    expect(theme()).toBeNull();
    const name = () => container.querySelector('input')?.name;
    const prerendered = name();

    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    const app = createSSRApp(CcSchemeSwitch);
    app.mount(container);
    onTestFinished(() => {
      app.unmount();
    });
    await nextTick();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(name()).toBe(prerendered);
    expect(container.querySelector<HTMLInputElement>('input:checked')?.value).toBe('dark');
    expect(theme()).toBe('dark');
  });
});
