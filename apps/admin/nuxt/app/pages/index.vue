<!--
  pages/index.vue — the admin's start page: the API status.
  Why: phase-1.md §6.5. It shows whether the API is up, in words (a mark beside them is
  hidden from screen readers), the admin's and the API's versions, and the API address it
  uses. It asks once when it opens and again only when someone clicks "Check again".
  How it connects: the wording comes from healthView() (app/utils/health-view.ts), the call
  from useApiClient(). It sits in the component library's CcContainer, inside the layout's
  <main>. Below the status,
  the error notice (noticeText() of useErrorNotice(), set by the error-reporting plugin) and a
  button that throws a test error, to prove reporting works end to end. app.vue shows this page
  at /admin/. Tested by test/nuxt/status-page.test.ts.
-->
<script setup lang="ts">
import CcContainer from '@chapelcore/vue-ui/components/CcContainer.vue';
import type { HealthView } from '~/utils/health-view';

// The host also serves this page's file by name, /admin/index.html, which is an address too.
definePageMeta({ alias: ['/index.html'] });

// window exists because the admin runs only in the browser (`ssr: false` in nuxt.config.ts).
const view = ref<HealthView>(CHECKING);
const running = ref(false);
const address = absoluteApiBase(useRuntimeConfig().public.apiBase, window.location.origin);
const client = useApiClient();

async function check() {
  // A click while a check is running is ignored. The button is not `disabled`, so keyboard
  // focus stays on it.
  if (running.value) {
    return;
  }
  // getHealth() never throws (it returns an error result instead), so `running` is always reset.
  running.value = true;
  view.value = CHECKING;
  view.value = healthView(await client.getHealth());
  running.value = false;
}

onMounted(check);

const notice = useErrorNotice();

// Each click throws a new error ("Test error 1", "Test error 2", …), so each one is reported
// until the page's limit; the same message twice would be a repeat and not sent again.
let testErrors = 0;
function throwTestError(): never {
  testErrors += 1;
  throw new Error(`Test error ${testErrors}`);
}
</script>

<template>
  <CcContainer>
    <h1>ChapelCore Admin</h1>

    <!-- The one live region: its text changes, it is never re-created, so each result is announced. -->
    <p role="status">
      <span v-if="view.mark" aria-hidden="true">{{ view.mark }}</span>
      {{ view.summary }}
    </p>
    <p v-if="view.detail">{{ view.detail }}</p>
    <p v-if="view.requestId">Reference: {{ view.requestId }}</p>

    <ul v-if="view.checks.length > 0">
      <li v-for="item in view.checks" :key="item.name">
        <span v-if="item.mark" aria-hidden="true">{{ item.mark }}</span>
        {{ item.name }}: {{ item.status }}
        <template v-if="item.message"> — {{ item.message }}</template>
      </li>
    </ul>

    <p>
      Admin version {{ buildInfo.version }}
      <template v-if="buildInfo.codename">({{ buildInfo.codename }})</template>
    </p>
    <p v-if="view.apiVersion">
      API version {{ view.apiVersion.version }}
      <template v-if="view.apiVersion.codename">({{ view.apiVersion.codename }})</template>
    </p>
    <p v-if="versionsDiffer(buildInfo, view.apiVersion)">
      The admin and the API are on different versions.
    </p>

    <p>API address: {{ address }}</p>
    <button type="button" @click="check">Check again</button>

    <!-- Always on the page and never re-created, so a screen reader announces it whenever its
         text changes (two errors with the same notice in a row are announced once). -->
    <p role="alert">{{ noticeText(notice) }}</p>
    <button type="button" @click="throwTestError">Test error reporting</button>
  </CcContainer>
</template>
