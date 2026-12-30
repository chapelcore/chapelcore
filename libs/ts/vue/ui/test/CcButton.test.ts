// CcButton.test.ts — the button component.
// Why: phase-2.md §6.3: a button by default that submits nothing by accident, a link when given
// `href`, and nothing happens when it is disabled.
// How it connects: mounts src/components/CcButton.vue with @vue/test-utils.
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CcButton from '../src/components/CcButton.vue';

const slots = { default: 'Send' };

// Vue skips a listener attached in the same millisecond as the event, which would let a test pass
// for the wrong reason. The fake clock moves on before every click.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Sends a link a click, and says whether following it was stopped. */
function click(element: Element): boolean {
  vi.advanceTimersByTime(1);
  return !element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('CcButton', () => {
  it('is a primary button of type button, named by its content', () => {
    const button = mount(CcButton, { slots });
    expect(button.find('button').exists()).toBe(true);
    expect(button.text()).toBe('Send');
    expect(button.attributes('type')).toBe('button');
    expect(button.classes()).toEqual(['cc-button', 'cc-button--primary']);
    expect(button.attributes('disabled')).toBeUndefined();
  });

  it.each(['primary', 'secondary', 'ghost'] as const)('has the %s variant class', (variant) => {
    const button = mount(CcButton, { props: { variant }, slots });
    expect(button.classes()).toEqual(['cc-button', `cc-button--${variant}`]);
  });

  it('takes another type', () => {
    const button = mount(CcButton, { props: { type: 'submit' }, slots });
    expect(button.attributes('type')).toBe('submit');
  });

  it("calls its user's click listener", () => {
    const onClick = vi.fn();
    const button = mount(CcButton, { attrs: { onClick }, slots });
    vi.advanceTimersByTime(1);
    button.get('button').element.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is not clickable when disabled', () => {
    const onClick = vi.fn();
    const button = mount(CcButton, { props: { disabled: true }, attrs: { onClick }, slots });
    expect(button.attributes('disabled')).toBeDefined();
    // click() does what a user's click does; a disabled button gets none.
    vi.advanceTimersByTime(1);
    button.get('button').element.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('is a link when given href, with no button attributes', () => {
    const link = mount(CcButton, { props: { href: '/give' }, slots });
    expect(link.find('a').exists()).toBe(true);
    expect(link.attributes('href')).toBe('/give');
    expect(link.text()).toBe('Send');
    expect(link.classes()).toEqual(['cc-button', 'cc-button--primary']);
    expect(link.attributes('type')).toBeUndefined();
    expect(link.attributes('role')).toBeUndefined();
    expect(link.attributes('aria-disabled')).toBeUndefined();
  });

  it("calls its user's click listener from the link form", () => {
    const onClick = vi.fn((event: MouseEvent) => {
      event.preventDefault(); // jsdom can't follow a link
    });
    const link = mount(CcButton, { props: { href: '/give' }, attrs: { onClick }, slots });
    click(link.get('a').element);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is an unavailable link that does nothing when disabled with href', () => {
    const onClick = vi.fn();
    const link = mount(CcButton, {
      props: { href: '/give', disabled: true },
      attrs: { onClick },
      slots,
    });
    expect(link.find('a').exists()).toBe(true);
    expect(link.attributes('href')).toBeUndefined();
    expect(link.attributes('role')).toBe('link');
    expect(link.attributes('aria-disabled')).toBe('true');
    // Nothing that belongs to a button, and nothing that puts it back in the tab order.
    expect(link.attributes('disabled')).toBeUndefined();
    expect(link.attributes('type')).toBeUndefined();
    expect(link.attributes('tabindex')).toBeUndefined();
    expect(click(link.get('a').element)).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
  });

  it.each(['onClickCapture', 'onClickOnce', 'onClickPassive'])(
    'does not call the %s listener of a disabled link',
    (listener) => {
      const spy = vi.fn();
      const link = mount(CcButton, {
        props: { href: '/give', disabled: true },
        attrs: { [listener]: spy },
        slots,
      });
      click(link.get('a').element);
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it.each(['onClick', 'onClickCapture', 'onClickOnce'])(
    'stops calling the %s listener of a link that becomes disabled',
    async (listener) => {
      const spy = vi.fn();
      const link = mount(CcButton, { props: { href: '/give' }, attrs: { [listener]: spy }, slots });
      await link.setProps({ disabled: true });
      expect(click(link.get('a').element)).toBe(true);
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it('is a link for an empty href too', () => {
    const link = mount(CcButton, { props: { href: '' }, slots });
    expect(link.find('a').exists()).toBe(true);
    expect(link.attributes('href')).toBe('');
  });

  it('works again when it is enabled', async () => {
    const onClick = vi.fn((event: MouseEvent) => {
      event.preventDefault();
    });
    const link = mount(CcButton, {
      props: { href: '/give', disabled: true },
      attrs: { onClick },
      slots,
    });
    await link.setProps({ disabled: false });
    expect(link.attributes('href')).toBe('/give');
    expect(link.attributes('aria-disabled')).toBeUndefined();
    click(link.get('a').element);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
