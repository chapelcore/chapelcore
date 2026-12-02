// settings.mjs — the ports, addresses and folders of the end-to-end test stack.
// Why: one place that says where everything runs, so the Playwright config, the preparation
// scripts and the tests always agree (phase-1.md §6.6). Checkpoint 1 adds the settings each
// API reads next to these.
// How it connects: imported by playwright.config.ts, stack/*.mjs and tests/. Everything uses
// 127.0.0.1, never localhost: CORS compares origins exactly, and a browser may resolve
// localhost to IPv6 while `php -S` listens on one address (R27).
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
};
