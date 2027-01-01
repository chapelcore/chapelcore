<!--
  app.vue — the admin's root component.
  Why: phase-2.md §6.5: each page is drawn inside a layout, so what surrounds the pages is
  written once.
  How it connects: Nuxt puts the page for the address (app/pages/) inside the default layout
  (app/layouts/default.vue), the admin's shell. A fatal error shows error.vue instead, without
  the shell. Tested by test/nuxt/app.test.ts.
-->
<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
