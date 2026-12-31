<!--
  CcContainer.vue — the element that holds a page's content.
  Why: phase-2.md §6.3: pages share one container, so their width has one hook.
  How it connects: puts the `cc-container` class on the element named by `as`; components.css in
  @chapelcore/theme gives it its width and side padding, on a page that loads it. The admin imports
  it from @chapelcore/vue-ui/components/CcContainer.vue.
-->
<script setup lang="ts">
const { as = 'div' } = defineProps<{ as?: string }>();
</script>

<template>
  <component :is="as" class="cc-container"><slot /></component>
</template>
