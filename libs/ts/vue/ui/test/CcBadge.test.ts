// CcBadge.test.ts — the badge component.
// Why: phase-2.md §6.3: a tone picks the colors, and the words are always there.
// How it connects: mounts src/components/CcBadge.vue with @vue/test-utils.
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CcBadge from '../src/components/CcBadge.vue';

const slots = { default: 'Youth' };

describe('CcBadge', () => {
  it('is a forest span with its text', () => {
    const badge = mount(CcBadge, { slots });
    expect(badge.find('span').exists()).toBe(true);
    expect(badge.text()).toBe('Youth');
    expect(badge.classes()).toEqual(['cc-badge', 'cc-badge--forest']);
  });

  it.each(['forest', 'teal', 'gold', 'danger'] as const)('has the %s tone class', (tone) => {
    const badge = mount(CcBadge, { props: { tone }, slots });
    expect(badge.classes()).toEqual(['cc-badge', `cc-badge--${tone}`]);
    expect(badge.text()).toBe('Youth');
  });
});
