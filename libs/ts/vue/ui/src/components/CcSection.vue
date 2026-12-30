<!--
  CcSection.vue — a band of a page with space above and below it.
  Why: phase-2.md §6.3: pages share one vertical rhythm.
  How it connects: puts the `cc-section` class on the element named by `as`; components.css in
  @chapelcore/theme gives it its padding. Put a CcContainer inside it to limit the width.
-->
<script setup lang="ts">
const { as = 'section' } = defineProps<{ as?: string }>();
</script>

<template>
  <component :is="as" class="cc-section"><slot /></component>
</template>
