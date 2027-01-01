<!--
  CcBadge.vue — a small colored label.
  Why: phase-2.md §6.3: categories and states share one pill. The words carry the meaning; the
  tone only decorates them.
  How it connects: a <span> with `cc-badge` and `cc-badge--<tone>`, styled by components.css in
  @chapelcore/theme. Each tone's text and background are an approved pair in tokens.json.
-->
<script setup lang="ts">
const { tone = 'forest' } = defineProps<{ tone?: 'forest' | 'teal' | 'gold' | 'danger' }>();
</script>

<template>
  <span class="cc-badge" :class="`cc-badge--${tone}`"><slot /></span>
</template>
