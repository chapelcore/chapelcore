// @vitest-environment node
// useColorScheme.server.test.ts — the color scheme while a page is prerendered.
// Why: phase-2.md §6.3: a prerendered page renders "System" without touching a window, and the
// server, which shares one value between all pages, never changes it.
// How it connects: renders src/components/CcSchemeSwitch.vue with Vue's server renderer in Node,
// where there is no window or document.
import { describe, expect, it } from 'vitest';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import CcSchemeSwitch from '../src/components/CcSchemeSwitch.vue';
import { useColorScheme } from '../src/composables/useColorScheme';

const Switch = { render: () => h(CcSchemeSwitch) };

const checked = (html: string) =>
  [...html.matchAll(/<input[^>]*>/g)]
    .map(([input]) => input)
    .filter((input) => /\schecked[\s>=]/.test(input))
    .map((input) => /value="([^"]*)"/.exec(input)?.[1]);

describe('useColorScheme without a window', () => {
  it('renders System', async () => {
    expect(typeof window).toBe('undefined');
    const html = await renderToString(createSSRApp(Switch));
    expect(checked(html)).toEqual(['system']);
  });

  it('ignores a choice, so one page cannot change the next', async () => {
    const Choosing = defineComponent({
      setup() {
        const { scheme } = useColorScheme();
        scheme.value = 'dark';
        return () => h('p', scheme.value);
      },
    });
    expect(await renderToString(createSSRApp(Choosing))).toBe('<p>system</p>');
    expect(checked(await renderToString(createSSRApp(Switch)))).toEqual(['system']);
  });
});
