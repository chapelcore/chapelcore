<!--
  error.vue — the page Nuxt shows instead of the app after a fatal error.
  Why: phase-1.md §6.5: Nuxt's own error pages bring colors of their own (E6), and this one
  gives the reference code once the error's report was sent with one, so it can be quoted
  and found in the API's log. The link reloads the home page.
  How it connects: Nuxt renders it with the error, in the component library's container so the
  text keeps clear of the window's edge; the outcome comes from useFatalReport(), kept by the
  error-reporting plugin. Tested by test/nuxt/error-page.test.ts.
-->
<script setup lang="ts">
import CcContainer from '@chapelcore/vue-ui/components/CcContainer.vue';
import type { NuxtError } from '#app';

defineProps<{ error: NuxtError }>();

const fatal = useFatalReport();
const reference = computed(() => (fatal.value?.status === 'sent' ? fatal.value.requestId : null));
const start = useRuntimeConfig().app.baseURL;
</script>

<template>
  <CcContainer as="main">
    <h1>Something went wrong</h1>
    <p v-if="reference">Reference: {{ reference }}</p>
    <p><a :href="start">Go to the start page</a></p>
  </CcContainer>
</template>
