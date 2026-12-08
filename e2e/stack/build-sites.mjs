// build-sites.mjs — build the admin and the site fresh, the way the host will serve them.
// Why: a test that passes against an old build proves nothing (R32), and the apps bake the
// API's address into the build, so the stack needs the admin twice: once for the working API
// and once for the "down" one (phase-1.md §6.6, 1.8 E3).
// How it connects: `pnpm e2e` runs it first. It copies each build's `.output/public/` into
// `e2e/.sites/<site>/`, which the static servers in playwright.config.ts serve; the admin goes
// under an `admin/` folder because its baseURL is /admin/.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { ORIGINS, SITES_DIR } from './settings.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

/**
 * `pnpm --filter <package> build`, with the API address the build bakes in.
 *
 * @param {string} pkg
 * @param {Record<string, string>} settings
 */
function build(pkg, settings) {
  execFileSync('pnpm', ['--filter', pkg, 'build'], {
    cwd: root,
    env: { ...process.env, ...settings },
    stdio: 'inherit',
  });
}

/**
 * Copy a finished build to `e2e/.sites/<folder>`.
 *
 * @param {string} app the app's folder under apps/
 * @param {string} folder where it goes under .sites/
 */
function publish(app, folder) {
  const destination = `${SITES_DIR}${folder}`;
  mkdirSync(destination, { recursive: true });
  cpSync(`${root}apps/${app}/.output/public`, destination, { recursive: true });
}

rmSync(SITES_DIR, { recursive: true, force: true });

// The apps import the TS core through its dist/, so build that first.
build('@chapelcore/core', {});

build('@chapelcore/admin', { CHAPELCORE_API_BASE: ORIGINS.api });
publish('admin/nuxt', 'admin-ok/admin');

build('@chapelcore/admin', { CHAPELCORE_API_BASE: ORIGINS.apiDbDown });
publish('admin/nuxt', 'admin-db-down/admin');

// The site's build needs an API address too: it sends its error reports there.
build('@chapelcore/web', {
  CHAPELCORE_API_BASE: ORIGINS.api,
  CHAPELCORE_SITE_NAME: 'E2E Test Church',
});
publish('web/nuxt', 'web');

console.log(`Built the admin twice and the site once into ${SITES_DIR}.`);
