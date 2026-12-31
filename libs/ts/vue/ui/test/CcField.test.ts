// CcField.test.ts — the form field component.
// Why: phase-2.md §6.3: the label is associated, the hint and error are described, and a field
// with an error is marked invalid.
// How it connects: mounts src/components/CcField.vue with @vue/test-utils; the prerender test
// renders it with Vue's server renderer and hydrates the result.
import { enableAutoUnmount, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSSRApp, defineComponent, h, nextTick } from 'vue';
import { renderToString } from 'vue/server-renderer';
import CcField from '../src/components/CcField.vue';

enableAutoUnmount(afterEach);

const TYPES = [
  ['text', 'INPUT'],
  ['email', 'INPUT'],
  ['textarea', 'TEXTAREA'],
  ['select', 'SELECT'],
] as const;
const options = [
  { value: '', label: 'Choose a subject' },
  { value: 'visit', label: 'Planning a visit' },
  { value: 'prayer', label: 'Prayer' },
];
const props = { label: 'Your name', modelValue: '' };

type Field = Pick<VueWrapper, 'get'>;
const control = (field: Field) => field.get('.cc-field__control');
const error = (field: Field) => field.get('.cc-field__error');
const describedBy = (field: Field) => control(field).attributes('aria-describedby');

/** Two fields in one app, as on a page: ids are unique within an app. */
const Page = defineComponent({
  setup: () => () =>
    h('form', [
      h(CcField, { label: 'First', modelValue: '', hint: 'As you like it', error: 'Too short' }),
      h(CcField, { label: 'Second', modelValue: 'ruth@example.com', type: 'email' }),
      h(CcField, { label: 'Third', modelValue: 'Hello', type: 'textarea', required: true }),
      h(CcField, { label: 'Fourth', modelValue: '', type: 'select', options, hint: 'Pick one' }),
    ]),
});

describe('CcField', () => {
  it('is a text input unless `type` says otherwise', () => {
    const field = mount(CcField, { props });
    expect(field.classes()).toEqual(['cc-field']);
    expect(control(field).element.tagName).toBe('INPUT');
    expect(control(field).attributes('type')).toBe('text');
  });

  it.each(TYPES)('labels its %s control', (type, tag) => {
    const field = mount(CcField, { props: { ...props, type, options }, attachTo: document.body });
    const label = field.get('label');
    const element = control(field).element;
    expect(element.tagName).toBe(tag);
    expect(label.text()).toBe('Your name');
    expect(element.id).not.toBe('');
    expect(label.attributes('for')).toBe(element.id);
    expect(label.element.control).toBe(element);
  });

  it('passes the input type through', () => {
    const field = mount(CcField, { props: { ...props, type: 'email' } });
    expect(control(field).attributes('type')).toBe('email');
  });

  it.each(TYPES)('describes nothing without a hint or error (%s)', (type) => {
    const field = mount(CcField, { props: { ...props, type, options } });
    expect(describedBy(field)).toBeUndefined();
    expect(control(field).attributes('aria-invalid')).toBe('false');
    expect(field.find('.cc-field__hint').exists()).toBe(false);
    expect(error(field).text()).toBe('');
  });

  it.each(TYPES)('describes its hint (%s)', (type) => {
    const hint = 'As you want to be called';
    const field = mount(CcField, { props: { ...props, type, options, hint } });
    const paragraph = field.get('.cc-field__hint');
    expect(paragraph.text()).toBe(hint);
    expect(describedBy(field)).toBe(paragraph.attributes('id'));
    expect(control(field).attributes('aria-invalid')).toBe('false');
  });

  it.each(TYPES)('is invalid and describes its error, in words (%s)', (type) => {
    const field = mount(CcField, { props: { ...props, type, options, error: 'Enter it.' } });
    expect(control(field).attributes('aria-invalid')).toBe('true');
    expect(error(field).text()).toBe('Error: Enter it.');
    expect(describedBy(field)).toBe(error(field).attributes('id'));
    // A hidden live region is never announced.
    expect(error(field).attributes('aria-hidden')).toBeUndefined();
  });

  it('describes the hint, then the error', () => {
    const field = mount(CcField, { props: { ...props, hint: 'A hint', error: 'Enter it.' } });
    const ids = [field.get('.cc-field__hint'), error(field)].map((p) => p.attributes('id'));
    expect(ids[0]).not.toBe(ids[1]);
    expect(describedBy(field)).toBe(ids.join(' '));
  });

  it.each([null, '', '  '])('has no hint or error for %j', (blank) => {
    const field = mount(CcField, { props: { ...props, hint: blank, error: blank } });
    expect(field.find('.cc-field__hint').exists()).toBe(false);
    expect(error(field).text()).toBe('');
    expect(describedBy(field)).toBeUndefined();
    expect(control(field).attributes('aria-invalid')).toBe('false');
  });

  it('announces an error that appears later, from an element that was already there', async () => {
    const field = mount(CcField, { props });
    const region = error(field).element;
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.getAttribute('aria-atomic')).toBe('true');
    // CSS :empty, which drops its margin, allows comments and nothing else.
    expect([...region.childNodes].every((node) => node.nodeType === Node.COMMENT_NODE)).toBe(true);

    await field.setProps({ error: 'Enter it.' });
    expect(error(field).element).toBe(region);
    expect(region.textContent.trim()).toBe('Error: Enter it.');
    expect(control(field).attributes('aria-invalid')).toBe('true');
    expect(describedBy(field)).toBe(region.id);

    await field.setProps({ error: null });
    expect(error(field).element).toBe(region);
    expect(region.textContent.trim()).toBe('');
    expect(control(field).attributes('aria-invalid')).toBe('false');
    expect(describedBy(field)).toBeUndefined();
  });

  it.each(TYPES)('binds its %s value with v-model', async (type) => {
    const field = mount(CcField, {
      props: { ...props, type, options, modelValue: 'visit' },
    });
    const element = control(field).element as HTMLInputElement;
    expect(element.value).toBe('visit');
    await control(field).setValue('prayer');
    expect(field.emitted('update:modelValue')?.at(-1)).toEqual(['prayer']);
    expect(control(field).attributes('readonly')).toBeUndefined();
    await field.setProps({ modelValue: '' });
    expect(element.value).toBe('');
  });

  it.each(['text', 'email', 'textarea'] as const)(
    'keeps the spaces in its %s value',
    async (type) => {
      const field = mount(CcField, { props: { ...props, type } });
      const element = control(field).element as HTMLInputElement;
      element.value = 'Ruth ';
      await control(field).trigger('input');
      // An email input drops the spaces around its value by itself.
      expect(field.emitted('update:modelValue')?.at(-1)).toEqual([element.value]);
      expect(element.value).toBe(type === 'email' ? 'Ruth' : 'Ruth ');
    },
  );

  it('follows its label, hint, options and required as they change', async () => {
    const field = mount(CcField, { props: { ...props, type: 'select', options: [] } });
    await field.setProps({ label: 'Subject', hint: 'Pick one', options, required: true });
    expect(field.get('label').text()).toContain('Subject');
    expect(describedBy(field)).toBe(field.get('.cc-field__hint').attributes('id'));
    expect(field.findAll('option')).toHaveLength(options.length);
    expect(control(field).attributes('required')).toBeDefined();
    expect(field.find('.cc-field__required').exists()).toBe(true);
    await field.setProps({ hint: null, required: false });
    expect(field.find('.cc-field__hint').exists()).toBe(false);
    expect(describedBy(field)).toBeUndefined();
    expect(control(field).attributes('required')).toBeUndefined();
    expect(field.find('.cc-field__required').exists()).toBe(false);
  });

  it('offers its options to a select, in order', () => {
    const field = mount(CcField, { props: { ...props, type: 'select', options } });
    const offered = field.findAll('option').map((option) => ({
      value: option.element.value,
      label: option.text(),
    }));
    expect(offered).toEqual(options);
    expect(field.findAll('option:disabled')).toHaveLength(0);
  });

  it.each(TYPES)('marks a required %s control, and says so beside the label', (type) => {
    const field = mount(CcField, { props: { ...props, type, options, required: true } });
    expect(control(field).attributes('required')).toBeDefined();
    const mark = field.get('label .cc-field__required');
    expect(mark.text()).toBe('(required)');
    // The control already says it is required, so the words aren't read twice.
    expect(mark.attributes('aria-hidden')).toBe('true');
    // Not invalid until the field has an error, even while empty.
    expect(control(field).attributes('aria-invalid')).toBe('false');
  });

  it.each(TYPES)('disables its %s control', async (type) => {
    const field = mount(CcField, { props: { ...props, type, options } });
    expect(control(field).attributes('disabled')).toBeUndefined();
    expect(control(field).attributes('required')).toBeUndefined();
    expect(field.find('.cc-field__required').exists()).toBe(false);
    await field.setProps({ disabled: true });
    expect(control(field).attributes('disabled')).toBeDefined();
  });

  it.each(TYPES)('passes other attributes and listeners to its %s control', async (type) => {
    const listeners = { onBlur: vi.fn(), onInput: vi.fn(), onChange: vi.fn() };
    const field = mount(CcField, {
      props: { ...props, type, options },
      attrs: {
        class: 'wide',
        name: 'subject',
        autocomplete: 'name',
        'data-test': 'x',
        ...listeners,
      },
    });
    expect(field.classes()).toEqual(['cc-field', 'wide']);
    expect(control(field).classes()).toEqual(['cc-field__control']);
    expect(control(field).attributes()).toMatchObject({
      name: 'subject',
      autocomplete: 'name',
      'data-test': 'x',
    });
    for (const attribute of ['name', 'autocomplete', 'data-test']) {
      expect(field.attributes(attribute)).toBeUndefined();
    }
    for (const event of ['blur', 'input', 'change']) await control(field).trigger(event);
    for (const listener of Object.values(listeners)) expect(listener).toHaveBeenCalledOnce();
  });

  it.each(TYPES)('keeps `style` and `hidden` off its %s control, for the whole field', (type) => {
    const attrs = { style: 'max-width: 20rem;', hidden: true };
    const field = mount(CcField, { props: { ...props, type, options }, attrs });
    expect(field.attributes('style')).toBe('max-width: 20rem;');
    expect(field.attributes('hidden')).toBeDefined();
    expect(control(field).attributes('style')).toBeUndefined();
    expect(control(field).attributes('hidden')).toBeUndefined();
  });

  it.each(TYPES)('keeps the id and ARIA attributes it wires itself (%s)', (type) => {
    const field = mount(CcField, {
      props: { ...props, type, options, error: 'Enter it.' },
      attrs: { id: 'mine', 'aria-describedby': 'other', 'aria-invalid': 'false' },
    });
    const element = control(field).element;
    expect(element.id).not.toBe('mine');
    expect(field.get('label').attributes('for')).toBe(element.id);
    expect(describedBy(field)).toBe(error(field).attributes('id'));
    expect(element.getAttribute('aria-invalid')).toBe('true');
  });

  it('has a textarea of five rows unless told otherwise', () => {
    const textarea = { ...props, type: 'textarea' as const };
    expect(control(mount(CcField, { props: textarea })).attributes('rows')).toBe('5');
    const taller = mount(CcField, { props: textarea, attrs: { rows: 10 } });
    expect(control(taller).attributes('rows')).toBe('10');
  });

  it('gives each field on a page its own ids', () => {
    const page = mount(Page);
    const ids = page.findAll('[id]').map((element) => element.element.id);
    expect(ids.length).toBeGreaterThanOrEqual(5);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has the same ids prerendered and in the browser', async () => {
    const html = await renderToString(createSSRApp(Page));
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    const ids = () => [...host.querySelectorAll('[id]')].map((element) => element.id);
    const prerendered = ids();
    expect(prerendered.length).toBeGreaterThanOrEqual(5);

    const warn = vi.spyOn(console, 'warn');
    const problem = vi.spyOn(console, 'error');
    const app = createSSRApp(Page);
    app.mount(host);
    await nextTick();
    expect(warn).not.toHaveBeenCalled();
    expect(problem).not.toHaveBeenCalled();
    expect(ids()).toEqual(prerendered);

    app.unmount();
    host.remove();
    vi.restoreAllMocks();
  });
});
