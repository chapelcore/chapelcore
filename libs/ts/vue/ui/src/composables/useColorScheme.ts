// useColorScheme.ts — the visitor's color scheme: follow the system, or always light or dark.
// Why: phase-2.md §6.3 and G9: one choice for the church's own screens, remembered on this device.
// How it connects: CcSchemeSwitch binds its radio buttons to `scheme`. The choice is kept in
// localStorage under `chapelcore-color-scheme` and written to <html> as `data-theme`, which the
// theme's tokens.css reads; with no attribute the CSS follows the system by itself. Every use
// shares one choice. Call it in a component's setup: each use reports `system` until its component
// has mounted, so a prerendered page hydrates without a mismatch, however late a part of it does.
import { computed, onMounted, ref } from 'vue';

export type ColorScheme = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'chapelcore-color-scheme';

// Outside the function, so there is one value for the whole page, not one for each component.
const choice = ref<ColorScheme>('system');
let started = false;

// Anything but `light` or `dark` (nothing stored, a damaged value) means `system`.
function toScheme(value: string | null): ColorScheme {
  return value === 'light' || value === 'dark' ? value : 'system';
}

function show(next: ColorScheme): void {
  choice.value = next;
  if (next === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', next);
  }
}

// The browser's settings can block storage, and then even reading it throws.
function read(): ColorScheme {
  try {
    return toScheme(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'system';
  }
}

function save(scheme: ColorScheme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, scheme);
  } catch {
    // Blocked or full: the choice still holds until the page is closed.
  }
}

// Another tab of this site changed the choice, or cleared storage (then `key` is null). The value
// is read again, because clearing sessionStorage sends the same event.
function onStorage(event: StorageEvent): void {
  if (event.key === STORAGE_KEY || event.key === null) {
    show(read());
  }
}

// Runs once, at the first mount or choice. The listener stays as long as the page does.
function start(): void {
  if (started) return;
  started = true;
  show(read());
  window.addEventListener('storage', onStorage);
}

function choose(next: ColorScheme): void {
  // While prerendering there is no window or document.
  if (typeof window === 'undefined') return;
  // Storage is read first, so that a later mount doesn't replace a choice made before it.
  start();
  show(next);
  save(next);
}

export function useColorScheme() {
  // One for each component that calls this, unlike `choice`.
  const mounted = ref(false);
  onMounted(() => {
    start();
    mounted.value = true;
  });

  const scheme = computed({
    get: () => (mounted.value ? choice.value : 'system'),
    set: choose,
  });

  return { scheme };
}
