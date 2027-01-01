// settings.mjs — the ports, addresses and folders of the end-to-end test stack.
// Why: one place that says where everything runs, so the Playwright config, the preparation
// scripts and the tests always agree (phase-1.md §6.6), and the settings every test API
// reads, so no setting is ever filled in from a developer's own .env (R29).
// How it connects: imported by playwright.config.ts, stack/*.mjs and tests/. Everything uses
// 127.0.0.1, never localhost: CORS compares origins exactly, and a browser may resolve
// localhost to IPv6 while `php -S` listens on one address (R27).
import { randomBytes } from 'node:crypto';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

/** The folder everything the stack writes goes into: storage, logs and access logs. */
export const STACK_DIR = fileURLToPath(new URL('../.stack/', import.meta.url));

/** The Laravel app's own storage folder, which the stack must never write to (R26). */
export const LARAVEL_STORAGE_DIR = fileURLToPath(
  new URL('../../apps/api/laravel/storage/', import.meta.url),
);

/** Each API and static server: its port. */
export const PORTS = {
  /** The API with no prefix and a working database. */
  api: 8100,
  /** The API whose database port is closed, so /health answers 503 "down". */
  apiDbDown: 8101,
  /** The API with the prefix "api" and no CORS (the shared-domain layout; contract suite only). */
  apiPrefixed: 8102,
  /** The site, built for the API on 8100. */
  web: 3100,
  /** The admin, built for the API on 8100. */
  adminOk: 3101,
  /** The admin, built for the API on 8101. */
  adminDbDown: 3102,
  /** The site, built with Libby's name and logo for the API on 8100. */
  webLogo: 3103,
};

/** @param {number} port */
const origin = (port) => `http://127.0.0.1:${String(port)}`;

export const ORIGINS = {
  api: origin(PORTS.api),
  apiDbDown: origin(PORTS.apiDbDown),
  apiPrefixed: origin(PORTS.apiPrefixed),
  web: origin(PORTS.web),
  adminOk: origin(PORTS.adminOk),
  adminDbDown: origin(PORTS.adminDbDown),
  webLogo: origin(PORTS.webLogo),
};

/** The Laravel app: where artisan runs, and the public folder `php -S` must be started in. */
export const LARAVEL_DIR = fileURLToPath(new URL('../../apps/api/laravel/', import.meta.url));
export const LARAVEL_PUBLIC_DIR = `${LARAVEL_DIR}public`;

/** version.json, the only place the version is written; the API reads it from here too. */
export const VERSION_FILE = fileURLToPath(new URL('../../version.json', import.meta.url));

/** The database every test API uses. `prepare-api.mjs` refuses to touch any other (R29). */
export const TEST_DATABASE = 'chapelcore_test';

/** A port nothing listens on: the "down" API's database lives there (1.8 E3). */
const CLOSED_DB_PORT = '3399';

/**
 * Where the test database listens. 3306 is MariaDB's own port, which CI's service uses too;
 * CHAPELCORE_E2E_DB_PORT points the stack at another server, as DB_PORT does for the Laravel
 * tests (phpunit.xml).
 */
const DB_PORT = process.env.CHAPELCORE_E2E_DB_PORT ?? '3306';

/** Different on every run and never written to a file: nothing here keeps encrypted data. */
const APP_KEY = `base64:${randomBytes(32).toString('base64')}`;

/**
 * Every setting a test API reads, written out in full. Variables already in the process
 * environment win over .env in Laravel, so whatever is set here can't be changed by the
 * developer's .env (R29).
 *
 * @param {object} api
 * @param {number} api.port
 * @param {string} api.prefix the API's path prefix ('' or 'api')
 * @param {string} api.corsOrigins the browser origins allowed to call it
 * @param {string} api.dbPort the port its database connection uses
 * @returns {Record<string, string>}
 */
function apiEnvironment({ port, prefix, corsOrigins, dbPort }) {
  return {
    APP_NAME: 'ChapelCore',
    APP_ENV: 'production',
    APP_DEBUG: 'false',
    APP_KEY,
    APP_URL: origin(port),
    DB_CONNECTION: 'mariadb',
    DB_URL: '',
    DB_SOCKET: '',
    MYSQL_ATTR_SSL_CA: '',
    DB_HOST: '127.0.0.1',
    DB_PORT: dbPort,
    DB_DATABASE: TEST_DATABASE,
    DB_USERNAME: 'chapelcore_test',
    DB_PASSWORD: 'chapelcore_test',
    CACHE_STORE: 'database',
    LOG_CHANNEL: 'chapelcore',
    LOG_LEVEL: 'debug',
    CHAPELCORE_API_PREFIX: prefix,
    CHAPELCORE_CORS_ORIGINS: corsOrigins,
    CHAPELCORE_ENV: 'test',
    CHAPELCORE_TRUSTED_PROXIES: '',
    CHAPELCORE_TLS_HOSTS: '',
    CHAPELCORE_VERSION_PATH: VERSION_FILE,
    LARAVEL_STORAGE_PATH: `${STACK_DIR}storage`,
    PHP_CLI_SERVER_WORKERS: '4',
  };
}

const browserOrigins = [ORIGINS.adminOk, ORIGINS.adminDbDown, ORIGINS.web, ORIGINS.webLogo].join(
  ',',
);

/**
 * The three test APIs: its port, its environment and the file its access log goes to.
 * The "down" API differs only in its database port.
 */
export const APIS = {
  ok: {
    port: PORTS.api,
    log: `${STACK_DIR}api-${String(PORTS.api)}.log`,
    env: apiEnvironment({
      port: PORTS.api,
      prefix: '',
      corsOrigins: browserOrigins,
      dbPort: DB_PORT,
    }),
  },
  dbDown: {
    port: PORTS.apiDbDown,
    log: `${STACK_DIR}api-${String(PORTS.apiDbDown)}.log`,
    env: apiEnvironment({
      port: PORTS.apiDbDown,
      prefix: '',
      corsOrigins: browserOrigins,
      dbPort: CLOSED_DB_PORT,
    }),
  },
  prefixed: {
    port: PORTS.apiPrefixed,
    log: `${STACK_DIR}api-${String(PORTS.apiPrefixed)}.log`,
    env: apiEnvironment({
      port: PORTS.apiPrefixed,
      prefix: 'api',
      corsOrigins: '',
      dbPort: DB_PORT,
    }),
  },
};

/**
 * The shell command that serves one API with PHP's built-in server. It must run in
 * LARAVEL_PUBLIC_DIR: Laravel's server.php takes the folder it was started in as the public
 * folder. `variables_order=EGPCS` makes PHP put environment variables in $_ENV and
 * $_SERVER, where Laravel looks for LARAVEL_STORAGE_PATH (R26). `exec` replaces the shell
 * with PHP, so stopping the server leaves no process behind holding the port; the server's
 * one line per request goes to the access log.
 *
 * @param {{ port: number, log: string }} api
 */
export function apiCommand({ port, log }) {
  const serverFile = `${LARAVEL_DIR}vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php`;
  return `exec php -d variables_order=EGPCS -S 127.0.0.1:${String(port)} "${serverFile}" >> "${log}" 2>&1`;
}

/** The folder the built sites are copied into, one folder per server's document root. */
export const SITES_DIR = fileURLToPath(new URL('../.sites/', import.meta.url));
