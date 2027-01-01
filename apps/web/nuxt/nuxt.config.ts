// nuxt.config.ts — the web app's Nuxt settings.
// Why: phase-1.md §6.5: the public site, prerendered to static HTML by `nuxt generate` so its
// text shows without JavaScript, with its build settings from the environment (E2 and E5),
// not indexed while it is a placeholder, and with Nuxt's telemetry and DevTools off so
// nothing leaves the machine.
// How it connects: build-settings.ts reads the environment; `nuxt generate` writes
// .output/public/, which 1.9 deploys to test only. The test folders are added to Nuxt's
// tsconfigs so the type check and ESLint see them. build.transpile: @chapelcore/vue-ui ships
// .vue and .ts source, which the app compiles (phase-2.md §6.3).
// The look (phase-2.md §6.5): Libby's theme, fonts and the shared stylesheets, then site.css.
// The logo setting decides at build time what `#church-logo` and `#church-logo-variants` are,
// and copies the church's icons into the build root; without it the build holds none of the
// artwork. Each font family's
// license text goes under licenses/fonts/, since a build otherwise holds the font files alone.
import { cpSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiBaseFrom,
  appHead,
  refuseNuxtOverrides,
  requireApiBase,
  siteLogoFrom,
  siteNameFrom,
} from './build-settings';

refuseNuxtOverrides(process.env);

const siteName = siteNameFrom(process.env);
const siteLogo = siteLogoFrom(process.env);

/** A folder of libs/shared/, for the files the build copies as they are. */
const shared = (folder: string) =>
  fileURLToPath(new URL(`../../../libs/shared/${folder}`, import.meta.url));

/** The file of app/church-logo/ for the logo setting. */
const churchLogoFile = (suffix: '' | '-variants') =>
  fileURLToPath(new URL(`./app/church-logo/${siteLogo || 'none'}${suffix}.ts`, import.meta.url));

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
  app: { head: appHead(siteName, siteLogo) },
  // Files of app/church-logo/, so the artwork is imported only by the church's own build.
  alias: {
    '#church-logo': churchLogoFile(''),
    '#church-logo-variants': churchLogoFile('-variants'),
  },
  css: [
    '@chapelcore/theme/libby/tokens.css',
    '@chapelcore/theme/libby/fonts.css',
    '@chapelcore/theme/css/base.css',
    '@chapelcore/theme/css/components.css',
    '~/assets/css/site.css',
  ],
  build: { transpile: ['@chapelcore/vue-ui'] },
  // A logo is always published as its own file, never written into a script or a page.
  vite: {
    build: {
      assetsInlineLimit: (file: string) =>
        /\/theme\/[^/]+\/logo\//.test(file) ? false : undefined,
    },
  },
  // No page links to /design, so it is listed rather than left to be found.
  prerender: { routes: ['/design'] },
  nitro: {
    publicAssets:
      siteLogo === '' ? [] : [{ dir: shared(`theme/${siteLogo}/logo/icons`), baseURL: '/' }],
  },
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
  runtimeConfig: { public: { apiBase: apiBaseFrom(process.env), siteName } },
  typescript: {
    nodeTsConfig: { include: ['../build-settings.ts', '../vitest.config.ts', '../test/unit/**/*'] },
  },
  telemetry: false,
  devtools: { enabled: false },
});
