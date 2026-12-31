<!--
  CcField.vue — one form field: a label, a control, an optional hint and an error message.
  Why: phase-2.md §6.3: every form field is labeled, described and marked invalid the same way.
  How it connects: a <div> with `cc-field`, styled by components.css in @chapelcore/theme. The
  control is an <input> (text or email), a <textarea> or a <select>, bound with v-model. Ids from
  useId() tie the label (`for`) and the hint and error (`aria-describedby`) to the control, and are
  the same in a prerendered page and in the browser. The error's paragraph is always there, so a
  screen reader announces a message that appears later. `class`, `style` and `hidden` stay on the
  wrapper; every other attribute (`name`, `autocomplete`, listeners, …) reaches the control, except
  `id`, `aria-describedby` and `aria-invalid`, which the field sets. A select needs `options`, and
  its first should have an empty value and ask for a choice.
  On a prerendered page, an email address typed or a choice made before the page's script runs is
  replaced by the model's value.
  For a form that uses it: set `novalidate` when it shows its own errors; move focus to the first
  field in error on each try, since a message that hasn't changed isn't announced again; reset it
  by resetting the values, because a native reset doesn't change them; and trim values when
  sending, not with `v-model.trim`, which can drop a space at the end while someone is still typing.
-->
<script setup lang="ts">
import { computed, useId } from 'vue';

defineOptions({ inheritAttrs: false });

const model = defineModel<string>({ required: true });

const {
  label,
  type = 'text',
  hint = null,
  error = null,
  options = [],
  required,
  disabled,
} = defineProps<{
  label: string;
  type?: 'text' | 'email' | 'textarea' | 'select';
  hint?: string | null;
  error?: string | null;
  options?: readonly { value: string; label: string }[];
  required?: boolean;
  disabled?: boolean;
}>();

const id = useId();
const hintId = `${id}-hint`;
const errorId = `${id}-error`;

const hasHint = computed(() => Boolean(hint?.trim()));
const hasError = computed(() => Boolean(error?.trim()));

// What every control gets, whatever its type.
const control = computed(() => {
  const describedBy = [hasHint.value ? hintId : '', hasError.value ? errorId : '']
    .filter(Boolean)
    .join(' ');

  return {
    id,
    required,
    disabled,
    'aria-describedby': describedBy || undefined,
    // Written either way: a browser may call an empty required select invalid by itself.
    'aria-invalid': hasError.value ? ('true' as const) : ('false' as const),
  };
});
</script>

<template>
  <div
    class="cc-field"
    v-bind="{ class: $attrs.class, style: $attrs.style }"
    :hidden="$attrs.hidden as boolean"
  >
    <label class="cc-field__label" :for="id">
      {{ label }}
      <span v-if="required" class="cc-field__required" aria-hidden="true">(required)</span>
    </label>
    <p v-if="hasHint" :id="hintId" class="cc-field__hint">{{ hint }}</p>
    <textarea
      v-if="type === 'textarea'"
      v-model="model"
      rows="5"
      v-bind="{ ...$attrs, class: undefined, style: undefined, hidden: undefined, ...control }"
      class="cc-field__control"
    />
    <select
      v-else-if="type === 'select'"
      v-model="model"
      v-bind="{ ...$attrs, class: undefined, style: undefined, hidden: undefined, ...control }"
      class="cc-field__control"
    >
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <input
      v-else
      v-model="model"
      v-bind="{ ...$attrs, class: undefined, style: undefined, hidden: undefined, ...control }"
      :type="type"
      class="cc-field__control"
    />
    <p :id="errorId" class="cc-field__error" aria-live="polite" aria-atomic="true">
      <template v-if="hasError">Error: {{ error }}</template>
    </p>
  </div>
</template>
