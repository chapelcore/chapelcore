// scheme-script.js — sets the stored color scheme before the admin is first drawn.
// Why: phase-2.md §6.5: the admin's CSS paints before its app starts, so without this a screen
// set to dark would show light for a moment on every load (and the other way round).
// How it connects: nuxt.config.ts puts this code, without these comment lines, in a <script> in
// <head>. It repeats the rule of useColorScheme() (@chapelcore/vue-ui): the same key, only
// `light` or `dark`, read inside `try`. Change both together. Tested by
// test/unit/scheme-script.test.ts.
try {
  const stored = localStorage.getItem('chapelcore-color-scheme');
  if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored;
} catch {
  // Storage is blocked: the page follows the system.
}
