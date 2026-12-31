<!--
  CcScripture.vue — a Bible quotation and where it is from.
  Why: phase-2.md §6.3: scripture looks the same everywhere, and is marked up as a quotation with
  a caption.
  How it connects: a <figure> with `cc-scripture`, holding a <blockquote> and a <figcaption>,
  styled by components.css in @chapelcore/theme. Link and focus colors aren't approved on the
  scripture background (tokens.json), so nothing clickable goes inside: `quote` and `reference`
  are strings, and there is no slot. Put a link to the passage after the component. A line break
  in `quote` is kept, for poetry. The component adds no quotation marks; components.css draws the
  dash before the reference.
-->
<script setup lang="ts">
defineProps<{ quote: string; reference: string }>();
</script>

<template>
  <figure class="cc-scripture">
    <blockquote class="cc-scripture__quote">{{ quote }}</blockquote>
    <figcaption v-if="reference.trim()" class="cc-scripture__reference">{{ reference }}</figcaption>
  </figure>
</template>
