<!--
  CcSchemeSwitch.vue — the System / Light / Dark switch.
  Why: phase-2.md §6.3 and G9: one switch for every screen that lets people pick a color scheme.
  How it connects: three radio buttons in a <fieldset>, styled by the `cc-scheme-switch` classes
  in components.css of @chapelcore/theme. They are bound to useColorScheme(), so every switch on
  a page shows the same choice. The radios are native: Tab reaches the chosen one, and the arrow
  keys move the choice. Each switch has its own `name` from useId(), because two groups with one
  name would be one group to the browser. `autocomplete="off"` stops the browser putting an old
  choice back after Back. On a prerendered page, a choice made before the page's script runs is
  replaced by the stored one.
-->
<script setup lang="ts">
import { useId } from 'vue';
import { useColorScheme } from '../composables/useColorScheme';

const { scheme } = useColorScheme();
const name = useId();

const options = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;
</script>

<template>
  <fieldset class="cc-scheme-switch">
    <legend class="cc-scheme-switch__legend">Color scheme</legend>
    <div class="cc-scheme-switch__options">
      <label v-for="option in options" :key="option.value" class="cc-scheme-switch__option">
        <input
          v-model="scheme"
          class="cc-scheme-switch__radio"
          type="radio"
          autocomplete="off"
          :name="name"
          :value="option.value"
        />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>
