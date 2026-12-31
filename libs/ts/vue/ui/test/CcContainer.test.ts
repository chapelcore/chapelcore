// CcContainer.test.ts — the container component.
// Why: phase-2.md §6.3: the element comes from `as`, and carries the `cc-container` class.
// How it connects: mounts src/components/CcContainer.vue with @vue/test-utils.
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CcContainer from '../src/components/CcContainer.vue';

describe('CcContainer', () => {
  it('is a div with the cc-container class around its content', () => {
    const wrapper = mount(CcContainer, { slots: { default: '<p>Welcome</p>' } });
    expect(wrapper.find('div.cc-container').exists()).toBe(true);
    expect(wrapper.get('p').text()).toBe('Welcome');
  });

  it('is the element named by `as`', () => {
    const wrapper = mount(CcContainer, { props: { as: 'main' } });
    expect(wrapper.find('main.cc-container').exists()).toBe(true);
  });
});
