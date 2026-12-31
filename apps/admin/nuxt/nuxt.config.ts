// nuxt.config.ts — the admin app's Nuxt settings.
// Why: phase-1.md §6.5: a browser-only app (ssr: false) built static by `nuxt generate` and
// served under /admin/, with its build settings from the environment (E2), never indexed,
// and with Nuxt's telemetry and DevTools off so nothing leaves the machine.
// How it connects: build-settings.ts reads the environment; `nuxt generate` writes
// .output/public/, which 1.9 deploys. The test folders are added to Nuxt's tsconfigs so the
// type check and ESLint see them. build.transpile: @chapelcore/vue-ui ships .vue and .ts source,
// which the app compiles (phase-2.md §6.3).
// The look (phase-2.md §6.5): Libby's theme, fonts and the shared stylesheets; scheme-script.js
// in <head>, so the stored color scheme is set before the first paint; ChapelCore's graphite
// icons copied into the build root, which is served at /admin/; and each font family's license
// text under licenses/fonts/, since a build otherwise holds the font files alone.
import { cpSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiBaseFrom,
  appHead,
  refuseNuxtOverrides,
  requireApiBase,
  siteNameFrom,
} from './build-settings';

refuseNuxtOverrides(process.env);

const BASE = '/admin/';

/** A folder of libs/shared/, which isn't a package the app could import from. */
const shared = (folder: string) =>
  fileURLToPath(new URL(`../../../libs/shared/${folder}`, import.meta.url));

/** scheme-script.js without its header: the page holds the code alone. */
const schemeScript = readFileSync(new URL('./scheme-script.js', import.meta.url), 'utf8').replace(
  /^\/\/.*\n/gm,
  '',
);

export default defineNuxtConfig({
  compatibilityDate: '2026-11-21',
  modules: [
    '@nuxt/eslint',
    // `nuxt generate` needs the real API address; dev, prepare and the tests don't.
    (_options, nuxt) => {
      if (nuxt.options.nitro.static === true) {
        requireApiBase(process.env);
      }
    },
  ],
  ssr: false,
  app: {
    baseURL: BASE,
    head: {
      ...appHead('ChapelCore Admin'),
      link: [
        { rel: 'icon', href: `${BASE}favicon.ico`, sizes: '32x32' },
        { rel: 'icon', href: `${BASE}favicon.svg`, type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: `${BASE}apple-touch-icon.png` },
        { rel: 'manifest', href: `${BASE}site.webmanifest` },
      ],
      script: [{ innerHTML: schemeScript, tagPosition: 'head' }],
    },
  },
  css: [
    '@chapelcore/theme/libby/tokens.css',
    '@chapelcore/theme/libby/fonts.css',
    '@chapelcore/theme/css/base.css',
    '@chapelcore/theme/css/components.css',
    '~/assets/css/admin.css',
  ],
  build: { transpile: ['@chapelcore/vue-ui'] },
  nitro: { publicAssets: [{ dir: shared('brand/graphite/icons'), baseURL: '/' }] },
  hooks: {
    'nitro:build:public-assets': (nitro) => {
      for (const family of readdirSync(shared('fonts'), { withFileTypes: true })) {
        if (family.isDirectory()) {
          cpSync(
            join(shared('fonts'), family.name, 'OFL.txt'),
            join(nitro.options.output.publicDir, 'licenses/fonts', family.name, 'OFL.txt'),
          );
        }
      }
    },
  },
  runtimeConfig: {
    public: { apiBase: apiBaseFrom(process.env), siteName: siteNameFrom(process.env) },
  },
  typescript: {
    nodeTsConfig: { include: ['../build-settings.ts', '../vitest.config.ts', '../test/unit/**/*'] },
  },
  telemetry: false,
  devtools: { enabled: false },
});
