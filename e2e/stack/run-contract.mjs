// run-contract.mjs — start the test APIs and run the contract suite against them, once per
// route layout.
// Why: the suite (libs/shared/contract/suite) only takes API addresses, so something has to
// start Laravel the way the host will run it. Doing it here, from the same settings the
// end-to-end tests use, keeps CI and a developer's machine identical (phase-1.md §6.6, E4).
// How it connects: `pnpm contract:suite` and the `contract` CI job run it. Each layout gets a
// clean database and storage (prepare-api.mjs), so the rate limiter starts at zero; the "down"
// API (database port closed) is shared by both layouts, since that case is about the database.
// A layout's ports are free again before the next one is prepared.
// A run starts with no logs, and both layouts' logs are left in e2e/.stack/ when it ends.
import { spawn, spawnSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { URL, fileURLToPath } from 'node:url';
import { isListening } from './ports.mjs';
import { APIS, LARAVEL_PUBLIC_DIR, ORIGINS, apiCommand } from './settings.mjs';

const PREPARE = fileURLToPath(new URL('./prepare-api.mjs', import.meta.url));

/** The two layouts: no prefix (its own API subdomain) and "api" (the shared domain). */
const LAYOUTS = [
  { name: 'no prefix', api: APIS.ok, base: ORIGINS.api },
  { name: 'prefix "api"', api: APIS.prefixed, base: `${ORIGINS.apiPrefixed}/api` },
];

/**
 * @param {number} port
 * @param {() => string | undefined} problem what is wrong with the server that should listen, if
 *   anything: waiting stops at once instead of running out the clock
 * @param {number} timeoutMs
 */
async function waitForPort(port, problem, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const broken = problem();
    if (broken !== undefined) {
      throw new Error(`The server for port ${String(port)} ${broken} before it listened.`);
    }
    if (await isListening(port)) {
      return;
    }
    await sleep(200);
  }
  throw new Error(`Nothing is listening on port ${String(port)} after ${String(timeoutMs)} ms.`);
}

/**
 * Waits for a stopped server's port to close: PHP's workers can still hold it for a few
 * milliseconds after the process has exited, and prepare-api.mjs refuses a taken port. A port
 * that stays taken is left for prepare-api.mjs to report.
 *
 * @param {number} port
 * @param {number} timeoutMs
 */
async function waitForFreePort(port, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && (await isListening(port))) {
    await sleep(50);
  }
}

/** @param {import('node:child_process').ChildProcess} child */
function exitProblem(child) {
  if (child.exitCode !== null) {
    return `exited with code ${String(child.exitCode)}`;
  }
  if (child.signalCode !== null) {
    return `was stopped by ${child.signalCode}`;
  }
  return undefined;
}

/**
 * Starts one API (see apiCommand in settings.mjs: `exec` makes the child PHP itself, so
 * killing it frees the port) and waits until it listens. A server that never gets there is
 * stopped before the error goes on, so no half-started PHP is left holding the port.
 *
 * @param {typeof APIS.ok} api
 * @returns {Promise<import('node:child_process').ChildProcess>}
 */
async function startApi(api) {
  if (await isListening(api.port)) {
    throw new Error(`Port ${String(api.port)} is already in use: stop the other server first.`);
  }
  const child = spawn('sh', ['-c', apiCommand(api)], {
    cwd: LARAVEL_PUBLIC_DIR,
    env: { ...process.env, ...api.env },
    stdio: 'ignore',
  });
  /** @type {Error | undefined} */
  let spawnError;
  child.on('error', (error) => {
    spawnError = error;
  });
  try {
    await waitForPort(api.port, () =>
      spawnError === undefined ? exitProblem(child) : `could not start (${spawnError.message})`,
    );
    return child;
  } catch (error) {
    await stop(child);
    throw error;
  }
}

/** @param {import('node:child_process').ChildProcess} child */
function stop(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve(undefined);
      return;
    }
    child.once('exit', () => resolve(undefined));
    if (!child.kill('SIGTERM')) {
      resolve(undefined); // it never started, so no 'exit' will come
    }
  });
}

let failed = false;

for (const [index, { name, api, base }] of LAYOUTS.entries()) {
  console.log(`\nContract suite, layout: ${name} (${base})`);
  // The first layout starts the run clean; the next one keeps the logs written so far.
  const args = index === 0 ? [PREPARE] : [PREPARE, '--keep-logs'];
  const prepared = spawnSync('node', args, { stdio: 'inherit' });
  if (prepared.status !== 0) {
    process.exit(1);
  }
  /** @type {import('node:child_process').ChildProcess[]} */
  const servers = [];
  try {
    // One push per server, as soon as it is ready: if the second fails, the first is stopped below.
    servers.push(await startApi(api));
    servers.push(await startApi(APIS.dbDown));
    const suite = spawnSync('pnpm', ['--filter', '@chapelcore/contract', 'test:suite'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        CHAPELCORE_CONTRACT_API_BASE: base,
        CHAPELCORE_CONTRACT_API_BASE_DOWN: ORIGINS.apiDbDown,
      },
    });
    failed ||= suite.status !== 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    failed = true;
  } finally {
    await Promise.all(servers.map(stop));
    await Promise.all([api.port, APIS.dbDown.port].map((port) => waitForFreePort(port)));
  }
}

process.exit(failed ? 1 : 0);
