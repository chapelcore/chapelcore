// CcCard.test.ts — the card component.
// Why: phase-2.md §6.3: a header only when titled, a heading at the chosen level, and the slot's
// content in the body.
// How it connects: mounts src/components/CcCard.vue with @vue/test-utils.
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CcCard from '../src/components/CcCard.vue';

const slots = { default: '<p>Sundays at 10:30</p>' };
const HEADINGS = 'h1, h2, h3, h4, h5, h6';

describe('CcCard', () => {
  it('is a div with its content in the body, and no header', () => {
    const card = mount(CcCard, { slots });
    expect(card.find('div.cc-card').exists()).toBe(true);
    expect(card.classes()).toEqual(['cc-card']);
    expect(card.get('.cc-card__body > p').text()).toBe('Sundays at 10:30');
    expect(card.find('.cc-card__header').exists()).toBe(false);
    expect(card.find(HEADINGS).exists()).toBe(false);
  });

  it('has an h2 in a header above the body when titled', () => {
    const card = mount(CcCard, { props: { title: 'Worship' }, slots });
    expect(card.get('.cc-card__header > h2.cc-card__title').text()).toBe('Worship');
    expect(card.findAll('.cc-card > *').map((child) => child.classes())).toEqual([
      ['cc-card__header'],
      ['cc-card__body'],
    ]);
    // A <header> outside <main> and the sectioning elements is announced as the page's banner.
    expect(card.find('header').exists()).toBe(false);
    // `title` names the card; it isn't left on the element as a tooltip.
    expect(card.attributes('title')).toBeUndefined();
  });

  it.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)('has an %s when `as` says so', (as) => {
    const card = mount(CcCard, { props: { title: 'Worship', as }, slots });
    expect(card.findAll(HEADINGS).map((heading) => heading.element.tagName)).toEqual([
      as.toUpperCase(),
    ]);
  });

  it.each([null, '', '  '])('has no header for the title %j', (title) => {
    const card = mount(CcCard, { props: { title }, slots });
    expect(card.find('.cc-card__header').exists()).toBe(false);
    expect(card.find(HEADINGS).exists()).toBe(false);
  });

  it('has nothing but the title, as text, in the band', () => {
    const link = '<a href="/give">Give</a>';
    const card = mount(CcCard, {
      props: { title: link },
      slots: { ...slots, title: link, header: link },
    });
    expect(card.find('.cc-card__header a').exists()).toBe(false);
    expect(card.get('.cc-card__title').text()).toBe(link);
  });

  it('has the featured class when featured', () => {
    const card = mount(CcCard, { props: { featured: true }, slots });
    expect(card.classes()).toEqual(['cc-card', 'cc-card--featured']);
  });
});
