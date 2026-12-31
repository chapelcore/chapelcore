// CcSection.test.ts — the page section component.
// Why: phase-2.md §6.3: the element comes from `as`, and carries the `cc-section` class.
// How it connects: mounts src/components/CcSection.vue with @vue/test-utils.
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CcSection from '../src/components/CcSection.vue';

describe('CcSection', () => {
  it('is a section with the cc-section class around its content', () => {
    const wrapper = mount(CcSection, { slots: { default: '<p>Welcome</p>' } });
    expect(wrapper.find('section').exists()).toBe(true);
    expect(wrapper.classes()).toEqual(['cc-section']);
    expect(wrapper.get('p').text()).toBe('Welcome');
  });

  it('is the element named by `as`', () => {
    const wrapper = mount(CcSection, { props: { as: 'footer' } });
    expect(wrapper.find('footer').exists()).toBe(true);
    expect(wrapper.classes()).toEqual(['cc-section']);
  });
});
