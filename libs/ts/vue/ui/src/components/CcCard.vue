<!--
  CcCard.vue — a raised box that groups related content, with an optional heading band.
  Why: phase-2.md §6.3: cards look the same everywhere, and a card's heading always sits on the
  background it was approved for.
  How it connects: a <div> with `cc-card` (and `cc-card--featured`), styled by components.css in
  @chapelcore/theme. The band is there only when `title` is given, and `as` is its heading level.
  `title` is a string, so nothing focusable goes in the band, where the focus ring isn't approved.
  The default slot is the body; links and buttons may go there. Put its text in elements such as
  <p>: the outer margins of the first and last element are removed. `featured` only changes the
  look, so anything it should tell the reader has to be said in words.
-->
<script setup lang="ts">
const {
  title = null,
  as = 'h2',
  featured,
} = defineProps<{
  title?: string | null;
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  featured?: boolean;
}>();
</script>

<template>
  <div class="cc-card" :class="{ 'cc-card--featured': featured }">
    <div v-if="title?.trim()" class="cc-card__header">
      <component :is="as" class="cc-card__title">{{ title }}</component>
    </div>
    <div class="cc-card__body"><slot /></div>
  </div>
</template>
