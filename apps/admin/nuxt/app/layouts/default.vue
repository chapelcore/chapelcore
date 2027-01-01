<!--
  layouts/default.vue — the admin's shell: what surrounds every page.
  Why: phase-2.md §6.5: a skip link (the first Tab stop), a top bar with the church's name, the
  version badge and the color-scheme switch, a navigation named "Admin" and one <main> that holds
  the page. On a narrow screen the navigation is behind a "Menu" button.
  How it connects: app.vue draws each page inside this layout. The name is the build's
  CHAPELCORE_SITE_NAME and the switch is the component library's CcSchemeSwitch. The colors are
  Libby's theme tokens (nuxt.config.ts loads the stylesheets). The switch's legend is hidden from
  sight (and still read aloud) to keep the top bar low. The bar stays on screen from 48rem up;
  app/assets/css/admin.css keeps that much clear, so the bar doesn't hide the focused element.
  Tested by test/nuxt/shell.test.ts, e2e/tests/admin.spec.ts and accessibility.spec.ts.
-->
<script setup lang="ts">
import CcSchemeSwitch from '@chapelcore/vue-ui/components/CcSchemeSwitch.vue';

const siteName = useRuntimeConfig().public.siteName;

// Whether the navigation is open. It only matters on a narrow screen: a wide one always shows it
// and has no menu button (the styles below).
const menuOpen = ref(false);
const menuButton = useTemplateRef<HTMLButtonElement>('menuButton');
const main = useTemplateRef<HTMLElement>('main');

// Choosing an entry closes the menu. The entry is hidden with it, so focus goes to the page.
function chooseEntry(): void {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  main.value?.focus();
}

// Escape closes the menu and gives focus back to the button that opened it.
function closeMenu(): void {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  menuButton.value?.focus();
}
</script>

<template>
  <div class="admin-shell">
    <!-- Focus is moved here, so the address and the history stay as they are. -->
    <a class="admin-skip" href="#main" @click.prevent="main?.focus()">Skip to main content</a>

    <header class="admin-topbar">
      <p class="admin-church">{{ siteName }}</p>
      <VersionBadge />
      <CcSchemeSwitch />
      <button
        ref="menuButton"
        type="button"
        class="cc-button cc-button--secondary admin-menu-button"
        aria-controls="admin-menu"
        :aria-expanded="menuOpen"
        @click="menuOpen = !menuOpen"
        @keydown.esc="closeMenu"
      >
        Menu
      </button>
    </header>

    <div class="admin-body">
      <nav
        id="admin-menu"
        class="admin-menu"
        :class="{ 'admin-menu--open': menuOpen }"
        aria-label="Admin"
        @keydown.esc="closeMenu"
      >
        <NuxtLink class="admin-menu__link" to="/" @click="chooseEntry">Status</NuxtLink>
      </nav>
      <main id="main" ref="main" class="admin-main" tabindex="-1">
        <slot />
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

/* Above the window until it has focus; still the first thing Tab reaches. */
.admin-skip {
  position: fixed;
  top: var(--theme-space-2);
  left: var(--theme-space-2);
  z-index: 2;
  padding: var(--theme-space-2) var(--theme-space-4);
  border: 1px solid var(--theme-border-control);
  border-radius: var(--theme-radius-lg);
  background: var(--theme-surface-raised);
  font-family: var(--theme-font-ui);
}

.admin-skip:not(:focus) {
  transform: translateY(calc(-100% - var(--theme-space-4)));
}

.admin-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--theme-space-2) var(--theme-space-4);
  padding: var(--theme-space-3) var(--theme-space-4);
  border-block-end: 1px solid var(--theme-border);
  background: var(--theme-topbar-bg);
}

.admin-church {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  font-family: var(--theme-font-ui);
  font-size: var(--theme-text-lg);
  font-weight: 600;
  line-height: var(--theme-text-lg-line-height);
}

/* On a phone the name wraps beside the version badge, which would else take a row of its own. */
@media not all and (min-width: 35rem) {
  .admin-church {
    flex-basis: 10rem;
  }
}

/* The switch without its legend on screen: one row high. Screen readers still read it. */
.admin-topbar :deep(.cc-scheme-switch__legend) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.admin-topbar :deep(.cc-scheme-switch__options) {
  padding-top: 0;
}

.admin-body {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.admin-menu {
  display: none;
  padding: var(--theme-space-2);
  border-block-end: 1px solid var(--theme-border);
  background: var(--theme-surface-raised);
}

.admin-menu--open {
  display: block;
}

/* The start padding leaves the room of the current page's bar, so the words don't move. */
.admin-menu__link {
  display: block;
  padding: var(--theme-space-2) var(--theme-space-3);
  padding-inline-start: calc(var(--theme-space-3) + 4px);
  color: var(--theme-text);
  font-family: var(--theme-font-ui);
  text-decoration: none;
}

.admin-menu__link:hover {
  background: var(--theme-ghost-hover-bg);
  text-decoration: underline;
}

/* The current page: a gold bar and heavier words, so color isn't the only sign. */
.admin-menu__link[aria-current='page'] {
  padding-inline-start: var(--theme-space-3);
  border-inline-start: 4px solid var(--theme-nav-current-marker);
  color: var(--theme-nav-current-text);
  font-weight: 600;
}

.admin-main {
  flex: 1;
  min-width: 0;
  padding-block: var(--theme-space-6);
}

/* The skip link and the menu focus <main>. Its ring is drawn inside it: outside, the top bar and
   the window's edges would cut it off. */
.admin-main:focus-visible {
  outline-offset: -2px;
}

@media (min-width: 48rem) {
  .admin-topbar {
    position: sticky;
    top: 0;
    z-index: 1;
  }

  /* The name takes what the badge and the switch leave and wraps there, so the bar stays low. */
  .admin-church {
    flex-basis: 0;
  }

  .admin-menu-button {
    display: none;
  }

  .admin-body {
    flex-direction: row;
  }

  .admin-menu {
    display: block;
    flex: none;
    width: 14rem;
    border-block-end: 0;
    border-inline-end: 1px solid var(--theme-border);
  }
}
</style>
