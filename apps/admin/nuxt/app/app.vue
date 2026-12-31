<!--
  app.vue — the admin's root component.
  Why: phase-2.md §6.5: each page is drawn inside a layout, so what surrounds the pages is
  written once.
  How it connects: Nuxt puts the page for the address (app/pages/) inside the default layout
  (app/layouts/). There is no layout file, so the page shows as it is. A fatal error shows
  error.vue instead. Tested by test/nuxt/app.test.ts.
-->
<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
