<!--
  pages/index.vue — the admin's start page: the API status.
  Why: phase-1.md §6.5. It shows whether the API is up, in words (a mark beside them is
  hidden from screen readers), the admin's and the API's versions, and the API address it
  uses. It asks once when it opens and again only when someone clicks "Check again".
  How it connects: the wording comes from healthView() (app/utils/health-view.ts), the call
  from useApiClient(). It sits in the component library's CcContainer, inside the layout's
  <main>, in three CcCards: the status, the versions and address, and the error report (the
  notice, noticeText() of useErrorNotice(), set by the error-reporting plugin, and a button that
  throws a test error, to prove reporting works end to end). Each status word is a CcBadge whose
  tone follows its mark. The ✓ and ✕ are drawn here in CSS, since the admin's font has neither.
  app.vue shows this page at /admin/. Tested by test/nuxt/status-page.test.ts,
  e2e/tests/admin.spec.ts and accessibility.spec.ts.
-->
<script setup lang="ts">
import CcBadge from '@chapelcore/vue-ui/components/CcBadge.vue';
import CcButton from '@chapelcore/vue-ui/components/CcButton.vue';
import CcCard from '@chapelcore/vue-ui/components/CcCard.vue';
import CcContainer from '@chapelcore/vue-ui/components/CcContainer.vue';
import type { HealthView, Mark } from '~/utils/health-view';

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

// A badge's tone follows the mark healthView() chose; without one (checking, or a status this
// admin doesn't know) it is the neutral teal.
const TONES = { '✓': 'forest', '!': 'gold', '✕': 'danger' } as const;
const toneFor = (mark: Mark | null) => (mark === null ? 'teal' : TONES[mark]);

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
  <CcContainer class="status-page">
    <h1>ChapelCore Admin</h1>

    <CcCard>
      <!-- The one live region: its text changes, it is never re-created, so each result is
           announced. -->
      <p role="status">
        <CcBadge class="status-summary" :tone="toneFor(view.mark)">
          <span v-if="view.mark" class="status-mark" :data-mark="view.mark" aria-hidden="true">{{
            view.mark
          }}</span>
          {{ view.summary }}
        </CcBadge>
      </p>
      <p v-if="view.detail">{{ view.detail }}</p>
      <p v-if="view.requestId">Reference: {{ view.requestId }}</p>

      <!-- `role="list"`: Safari stops announcing a list that has no bullets without it. -->
      <ul v-if="view.checks.length > 0" class="status-checks" role="list">
        <li v-for="item in view.checks" :key="item.name">
          <span v-if="item.mark" class="status-mark" :data-mark="item.mark" aria-hidden="true">{{
            item.mark
          }}</span>
          {{ item.name }}: <CcBadge :tone="toneFor(item.mark)">{{ item.status }}</CcBadge>
          <template v-if="item.message"> — {{ item.message }}</template>
        </li>
      </ul>

      <CcButton @click="check">Check again</CcButton>
    </CcCard>

    <CcCard>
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
    </CcCard>

    <CcCard>
      <!-- Always on the page and never re-created, so a screen reader announces it whenever its
           text changes (two errors with the same notice in a row are announced once). Empty, it
           takes no room; it is never hidden, or it wouldn't be announced. -->
      <p class="status-alert" role="alert">{{ noticeText(notice) }}</p>
      <CcButton variant="secondary" @click="throwTestError">Test error reporting</CcButton>
    </CcCard>
  </CcContainer>
</template>

<style scoped>
.status-page {
  display: grid;
  grid-template-columns: minmax(0, 40rem);
  gap: var(--theme-space-4);
}

.status-page h1 {
  margin: 0;
  font-size: var(--theme-text-3xl);
  line-height: var(--theme-text-3xl-line-height);
}

/* The page's main words: a larger badge, its pill shape kept so it doesn't pass for a button. */
.status-summary {
  gap: var(--theme-space-2);
  padding: var(--theme-space-2) var(--theme-space-4);
  font-size: var(--theme-text-lg);
  font-weight: 600;
  line-height: var(--theme-text-lg-line-height);
}

/* When the words wrap, the mark stays beside the first line. */
.status-summary .status-mark {
  align-self: flex-start;
  margin-top: calc((var(--theme-text-lg-line-height) - 1em) / 2);
}

/* The column may be narrower than a long word, which then wraps as it does in the card. */
.status-checks {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--theme-space-2);
  margin-block: var(--theme-space-4);
  padding: 0;
  list-style: none;
}

/* The box each mark takes. The ✓ and ✕ characters stay in the page, for the words a test or a
   copy reads, but are moved out of it; a stroke is drawn in the color of the words beside it. */
.status-mark {
  position: relative;
  display: inline-block;
  flex: none;
  width: 1em;
  height: 1em;
  line-height: 1;
  vertical-align: -0.125em;
}

.status-mark[data-mark='✓'],
.status-mark[data-mark='✕'] {
  overflow: hidden;
  text-indent: 200%;
  white-space: nowrap;
}

.status-mark[data-mark='!'] {
  text-align: center;
  vertical-align: baseline;
}

.status-mark[data-mark='✓']::before {
  position: absolute;
  top: 0.1em;
  left: 0.32em;
  width: 0.36em;
  height: 0.65em;
  border: solid;
  border-width: 0 0.15em 0.15em 0;
  content: '';
  transform: rotate(45deg);
}

.status-mark[data-mark='✕']::before,
.status-mark[data-mark='✕']::after {
  position: absolute;
  top: 0.075em;
  left: 0.425em;
  height: 0.85em;
  border-inline-start: 0.15em solid;
  content: '';
  transform: rotate(45deg);
}

.status-mark[data-mark='✕']::after {
  transform: rotate(-45deg);
}

.status-alert {
  margin: 0;
}

.status-alert:not(:empty) {
  margin-bottom: var(--theme-space-4);
  padding: var(--theme-space-3) var(--theme-space-4);
  border-inline-start: 4px solid var(--theme-danger);
  border-radius: var(--theme-radius-lg);
  background: var(--theme-danger-bg);
}
</style>
