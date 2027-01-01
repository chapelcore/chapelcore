// shell.test.ts — the admin's shell: what surrounds every page.
// Why: phase-2.md §6.5: a skip link first, a top bar with the church's name, the version badge
// and the scheme switch, a navigation named "Admin" behind a menu button on narrow screens, and one <main>.
// How it connects: mounts app/layouts/default.vue in Vitest's `nuxt` project with a paragraph
// as the page. jsdom applies no styles, so what shows at which width, and the focus ring, are
// checked by e2e/tests/accessibility.spec.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { enableAutoUnmount } from '@vue/test-utils';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { h } from 'vue';
import DefaultLayout from '~/layouts/default.vue';

enableAutoUnmount(afterEach);

/** Attached to the document, so that focus() works. */
async function mountShell() {
  const shell = await mountSuspended(DefaultLayout, {
    slots: { default: () => h('p', 'The page') },
    attachTo: document.body,
  });
  const menu = shell.get('button[aria-expanded]');
  const main = shell.get('main');
  return { shell, menu, main };
}

describe("the admin's shell", () => {
  it('has one banner with the church name and the color-scheme switch', async () => {
    const { shell } = await mountShell();
    expect(shell.findAll('header')).toHaveLength(1);
    expect(shell.get('header .admin-church').text()).toBe('ChapelCore');
    expect(shell.get('header').get('legend').text()).toBe('Color scheme');
  });

  it('has the version badge between the church name and the switch', async () => {
    const { shell } = await mountShell();
    const bar = [...shell.get('header').element.children].map((child) => child.classList[0]);
    expect(bar).toEqual(['admin-church', 'version-badge', 'cc-scheme-switch', 'cc-button']);
  });

  it('holds the page in one <main> that can take focus', async () => {
    const { shell, main } = await mountShell();
    expect(shell.findAll('main')).toHaveLength(1);
    expect(main.attributes('tabindex')).toBe('-1');
    expect(main.text()).toBe('The page');
  });

  it('has a navigation named "Admin" with the Status entry, not in a list', async () => {
    const { shell } = await mountShell();
    const nav = shell.get('nav[aria-label="Admin"]');
    expect(nav.findAll('a').map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['Status', '/admin/'],
    ]);
    expect(shell.find('li').exists()).toBe(false);
  });

  it('starts with a skip link that moves focus to the main content', async () => {
    const { shell, main } = await mountShell();
    const first = shell.get('a, button, input');
    expect(first.text()).toBe('Skip to main content');
    expect(first.attributes('href')).toBe('#main');
    expect(main.attributes('id')).toBe('main');

    await first.trigger('click');
    expect(document.activeElement).toBe(main.element);
  });

  it('has a "Menu" button that says whether the navigation is open', async () => {
    const { shell, menu } = await mountShell();
    expect(menu.text()).toBe('Menu');
    expect(menu.attributes('type')).toBe('button');
    expect(menu.attributes('aria-controls')).toBe(shell.get('nav').attributes('id'));
    expect(menu.attributes('aria-expanded')).toBe('false');

    await menu.trigger('click');
    expect(menu.attributes('aria-expanded')).toBe('true');
    expect(shell.get('nav').classes()).toContain('admin-menu--open');

    await menu.trigger('click');
    expect(menu.attributes('aria-expanded')).toBe('false');
    expect(shell.get('nav').classes()).not.toContain('admin-menu--open');
  });

  it.each(['button', 'nav a'])(
    'closes the menu on Escape from "%s" and focuses the button',
    async (from) => {
      const { shell, menu } = await mountShell();
      await menu.trigger('click');
      const start = from === 'button' ? menu : shell.get(from);
      (start.element as HTMLElement).focus();

      await start.trigger('keydown', { key: 'Escape' });
      expect(menu.attributes('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(menu.element);
    },
  );

  it('leaves focus alone on Escape while the menu is closed', async () => {
    const { shell } = await mountShell();
    const link = shell.get('nav a');
    (link.element as HTMLElement).focus();

    await link.trigger('keydown', { key: 'Escape' });
    expect(document.activeElement).toBe(link.element);
  });

  it('closes the menu when an entry is chosen, and focuses the main content', async () => {
    const { shell, menu, main } = await mountShell();
    await menu.trigger('click');

    await shell.get('nav a').trigger('click');
    expect(menu.attributes('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(main.element);
  });

  it('leaves focus on an entry chosen while the menu is closed (a wide screen)', async () => {
    const { shell } = await mountShell();
    const link = shell.get('nav a');
    (link.element as HTMLElement).focus();

    await link.trigger('click');
    expect(document.activeElement).toBe(link.element);
  });
});
