// CcScripture.test.ts — the scripture component.
// Why: phase-2.md §6.3: a quotation and its reference as a figure, and nothing clickable inside,
// because link and focus colors aren't approved on its background.
// How it connects: mounts src/components/CcScripture.vue with @vue/test-utils.
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CcScripture from '../src/components/CcScripture.vue';

const props = { quote: 'For God so loved the world', reference: 'John 3:16' };

describe('CcScripture', () => {
  it('is a figure holding a blockquote, then its caption', () => {
    const figure = mount(CcScripture, { props });
    expect(figure.find('figure.cc-scripture').exists()).toBe(true);
    expect(figure.classes()).toEqual(['cc-scripture']);
    const children = figure.findAll('.cc-scripture > *');
    expect(children.map((child) => [child.element.tagName, ...child.classes()])).toEqual([
      ['BLOCKQUOTE', 'cc-scripture__quote'],
      ['FIGCAPTION', 'cc-scripture__reference'],
    ]);
  });

  it('has the quotation in the blockquote and the reference in the caption', () => {
    const figure = mount(CcScripture, { props });
    expect(figure.get('blockquote').text()).toBe('For God so loved the world');
    expect(figure.get('figcaption').text()).toBe('John 3:16');
  });

  it.each(['', '  '])('has no caption for the reference %j', (reference) => {
    const figure = mount(CcScripture, { props: { ...props, reference } });
    expect(figure.find('figcaption').exists()).toBe(false);
  });

  it('keeps the line breaks of poetry', () => {
    const quote = 'The Lord is my shepherd;\nI shall not want.';
    const figure = mount(CcScripture, { props: { ...props, quote } });
    expect(figure.get('blockquote').element.textContent).toContain(quote);
  });

  it('shows markup as text, so no link gets in', () => {
    const quote = '<a href="/john">For God so loved the world</a>';
    const figure = mount(CcScripture, { props: { quote, reference: '<button>Share</button>' } });
    expect(figure.find('a, button').exists()).toBe(false);
    expect(figure.get('blockquote').text()).toBe(quote);
  });

  it('has no slot to put a link or button in', () => {
    const figure = mount(CcScripture, {
      props,
      slots: { default: '<a href="/john">Read the chapter</a>' },
    });
    expect(figure.find('a').exists()).toBe(false);
  });
});
