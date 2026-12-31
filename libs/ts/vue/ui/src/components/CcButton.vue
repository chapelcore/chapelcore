<!--
  CcButton.vue — a button, or a link that looks like one.
  Why: phase-2.md §6.3: actions look and behave the same everywhere.
  How it connects: a <button> (`type` defaults to `button`, so it submits no form by accident), or
  an <a> when `href` is given. components.css in @chapelcore/theme styles `cc-button` and
  `cc-button--<variant>`. A disabled link keeps no `href`, so it goes nowhere and leaves the tab
  order; `role="link"` and `aria-disabled` keep it announced as an unavailable link.
-->
<script setup lang="ts">
const {
  variant = 'primary',
  type = 'button',
  href = null,
  disabled,
} = defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost';
  type?: 'button' | 'submit' | 'reset';
  href?: string | null;
  disabled?: boolean;
}>();

// A disabled <button> gets no click from the browser, but a disabled link does, so the link form
// stops it. In the capture phase this runs ahead of the click listeners of whoever uses the
// component, except a `.capture.once` or `.capture.passive` one added while the link was enabled.
// It is bound only while disabled: beside a second listener, Vue can skip the user's one for a
// click in the same millisecond as the mount.
function stopClick(event: MouseEvent) {
  event.preventDefault();
  event.stopImmediatePropagation();
}
</script>

<template>
  <a
    v-if="href !== null"
    class="cc-button"
    :class="`cc-button--${variant}`"
    :href="disabled ? undefined : href"
    :role="disabled ? 'link' : undefined"
    :aria-disabled="disabled ? 'true' : undefined"
    v-bind="disabled ? { onClickCapture: stopClick } : {}"
  >
    <slot />
  </a>
  <button
    v-else
    class="cc-button"
    :class="`cc-button--${variant}`"
    :type="type"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>
