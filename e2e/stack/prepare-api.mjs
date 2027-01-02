// prepare-api.mjs — give the test APIs an empty database and a fresh storage folder.
// Why: every run starts from the same state: no log lines or rate-limit counts from an earlier
// run, no tables left over (phase-1.md §6.6, R31). It runs before Playwright starts any server,
// because Playwright starts its servers before its own globalSetup (R28).
// How it connects: `pnpm e2e` and `pnpm contract:suite` call it; it uses the same settings as
// the servers (settings.mjs), so artisan sees exactly the database the API will. The contract
// suite passes `--keep-logs` for its second route layout, so the first layout's logs stay. While a
// test API port is taken it does nothing: another run is using that database and that folder.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { mkdirSync, rmSync } from 'node:fs';
import process from 'node:process';
import { isListening } from './ports.mjs';
import { APIS, LARAVEL_DIR, PORTS, STACK_DIR, TEST_DATABASE } from './settings.mjs';

/**
 * Run artisan against the test database, with the test settings and nothing from .env.
 *
 * @param {string[]} args
 * @returns {string}
 */
function artisan(args) {
  return execFileSync('php', [`${LARAVEL_DIR}artisan`, ...args], {
    cwd: LARAVEL_DIR,
    env: { ...process.env, ...APIS.ok.env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

// Both steps below would pull the ground from under a running stack: the folder is emptied, and so
// is the database, which every worktree shares. A taken API port is the sign of one.
const apiPorts = [PORTS.api, PORTS.apiDbDown, PORTS.apiPrefixed];
const listening = await Promise.all(apiPorts.map(isListening));
const taken = apiPorts.filter((_, index) => listening[index]);
if (taken.length > 0) {
  console.error(
    `Refusing to go on, test API ports already in use: ${taken.join(', ')}.\n` +
      'Stop the other `pnpm e2e` or `pnpm contract:suite` run (it may be in another worktree), ' +
      `or whatever else holds the port. Neither ${STACK_DIR} nor the database was touched.`,
  );
  process.exit(1);
}

// Everything the stack writes is in one folder, so a run starts clean and CI uploads it whole.
// With `--keep-logs`, only Laravel's app and framework storage (the heartbeat file included) are
// removed: the access logs and storage/logs stay, and new lines are added to them.
const stale = process.argv.includes('--keep-logs')
  ? [`${STACK_DIR}storage/app`, `${STACK_DIR}storage/framework`]
  : [STACK_DIR];
for (const path of stale) {
  rmSync(path, { recursive: true, force: true });
}
for (const folder of ['app', 'framework/cache', 'framework/sessions', 'framework/views', 'logs']) {
  mkdirSync(`${STACK_DIR}storage/${folder}`, { recursive: true });
}

// The one safety check: migrate:fresh drops every table, so never run it on another database
// (for example a developer's own chapelcore_dev, reached through a stray DB_URL) (R29).
/** @type {{ platform: { config: { database?: string } } }} */
const shown = JSON.parse(artisan(['db:show', '--json']));
const database = shown.platform.config.database;
if (database !== TEST_DATABASE) {
  console.error(
    `Refusing to go on: the API's database is "${String(database)}", not "${TEST_DATABASE}".`,
  );
  process.exit(1);
}

artisan(['migrate:fresh', '--force']);
artisan(['chapelcore:heartbeat']);
console.log(`Test database "${TEST_DATABASE}" is empty and migrated; storage is in ${STACK_DIR}.`);
