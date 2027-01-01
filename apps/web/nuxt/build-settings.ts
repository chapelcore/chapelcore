// build-settings.ts — the web's build settings, read from environment variables.
// Why: a static build bakes them in (phase-1.md §6.5 E2). The API address must be one the
// browser can use, and `nuxt generate` must never quietly fall back to localhost (risk R22).
// The site name lets each church's build show its own name (E5), and the logo setting shows
// that church's logo (phase-2.md §6.5).
// How it connects: nuxt.config.ts calls apiBaseFrom() for runtimeConfig.public.apiBase,
// requireApiBase() when generating, siteNameFrom() and siteLogoFrom() for
// runtimeConfig.public.siteName and for the logo files the build holds (`#church-logo` and
// `#church-logo-variants`), and appHead() for the page head. The API and name rules are the admin's, repeated because each
// app has its own copy. Tested by test/unit/build-settings.test.ts.

export type Env = Readonly<Record<string, string | undefined>>;

/** The local API (`php artisan serve`), used by `nuxt dev`, `nuxt prepare` and the tests. */
export const DEV_API_BASE = 'http://localhost:8000';

const SETTING = 'CHAPELCORE_API_BASE';
// http(s)://host…, or a path on this site such as /api (D16), but never //host or /\host,
// which the browser reads as another site; no backslashes at all.
const VALID = /^(https?:\/\/[^/\s\\]+(\/[^\s\\]*)?|\/[^/\s\\][^\s\\]*)$/;

/** `{apiBase}` from CHAPELCORE_API_BASE without trailing slashes; the local API when unset. */
export function apiBaseFrom(env: Env): string {
  const raw = (env[SETTING] ?? '').trim();
  if (raw === '') {
    return DEV_API_BASE;
  }
  const value = raw.replace(/\/+$/, '');
  if (!VALID.test(value)) {
    throw new Error(
      `${SETTING} is "${raw}": use an address such as https://api.example.org or a path such as /api`,
    );
  }
  return value;
}

/** Stops `nuxt generate` when the address is missing or invalid. */
export function requireApiBase(env: Env): void {
  if ((env[SETTING] ?? '').trim() === '') {
    throw new Error(
      `${SETTING} is not set: the static build needs the API address (see .env.example)`,
    );
  }
  apiBaseFrom(env);
}

/** Shown when CHAPELCORE_SITE_NAME is unset (E5). */
export const DEFAULT_SITE_NAME = 'ChapelCore';

/** The church's name from CHAPELCORE_SITE_NAME, or ChapelCore. */
export function siteNameFrom(env: Env): string {
  const name = (env.CHAPELCORE_SITE_NAME ?? '').trim();
  return name === '' ? DEFAULT_SITE_NAME : name;
}

/** The church logo a build shows: Libby's, or none. */
export type SiteLogo = '' | 'libby';

/**
 * The only name Libby's logo may stand beside: the Nazarene logo is never shown next to
 * another church's name (phase-2.md §6.5). scripts/deploy/build-release.mjs has the same rule.
 */
const LIBBY_NAME = 'Libby Church of the Nazarene';

/**
 * The church logo from CHAPELCORE_SITE_LOGO, none when unset. Any other value stops the build
 * rather than leaving the logo out unnoticed.
 */
export function siteLogoFrom(env: Env): SiteLogo {
  const logo = (env.CHAPELCORE_SITE_LOGO ?? '').trim();
  if (logo === '') {
    return '';
  }
  if (logo !== 'libby') {
    throw new Error(`CHAPELCORE_SITE_LOGO is "${logo}": use libby, or leave it empty`);
  }
  if (siteNameFrom(env) !== LIBBY_NAME) {
    throw new Error(`CHAPELCORE_SITE_LOGO=libby needs CHAPELCORE_SITE_NAME="${LIBBY_NAME}"`);
  }
  return logo;
}

/** Set by `nuxt dev` itself (its generated dev appSecret); it replaces none of our settings. */
const NUXT_OWN = new Set(['NUXT_APP_SECRET_GENERATED']);

/**
 * Stops the build when a NUXT_PUBLIC_* or NUXT_APP_* variable is set: Nuxt would let it
 * replace a setting from this file (the API address, the base path) without these checks.
 * Nuxt's own marker is allowed, so `nuxt dev` can reload this config in the same process.
 */
export function refuseNuxtOverrides(env: Env): void {
  const names = Object.keys(env).filter(
    (name) =>
      (name.startsWith('NUXT_PUBLIC_') || name.startsWith('NUXT_APP_')) && !NUXT_OWN.has(name),
  );
  if (names.length > 0) {
    throw new Error(
      `${names.join(', ')} would replace a ChapelCore build setting unchecked; ` +
        'remove it and use the CHAPELCORE_* settings in .env.example',
    );
  }
}

/** A church's tab and home-screen icons; a build with its logo copies the files to the root. */
const CHURCH_ICONS = [
  { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
  { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
  { rel: 'manifest', href: '/site.webmanifest' },
] as const;

/**
 * The page head: English, the title, not indexed (the placeholder is only on test), light or
 * dark as the system says (`color-scheme`), chosen before any CSS loads, and the church's
 * icons only with its logo (phase-2.md §6.6).
 */
export function appHead(title: string, logo: SiteLogo) {
  return {
    htmlAttrs: { lang: 'en' },
    title,
    meta: [
      { name: 'robots', content: 'noindex' },
      { name: 'color-scheme', content: 'light dark' },
    ],
    link: logo === '' ? [] : CHURCH_ICONS.map((icon) => ({ ...icon })),
  };
}
