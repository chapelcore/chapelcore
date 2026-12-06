// check-deploy.mjs — ask a deployed environment whether the release just switched in is the
// one that is serving, and whether it is set up correctly.
// Why: `current` can point at the new release while PHP still serves the old one for up to two
// minutes (R45), and a release can start and still be wrong (an old frontend, the wrong API
// address, CORS too open, a cookie, no certificate-renewal path). The deploy job needs one
// answer, "keep this release" or "switch back", from outside the server, the way a visitor
// sees it (phase-1.md §6.7 "check-deploy").
// How it connects: deploy.yml runs `node scripts/deploy/check-deploy.mjs <command> <id>` after
// server.sh's `switch`, with the environment's public addresses in CHAPELCORE_API_BASE and
// CHAPELCORE_SITE_URL. `poll` waits for the new id, `verify` checks the rest, `poll-gone` waits
// for a failed id to disappear after a rollback. A non-zero exit fails the step, which starts
// the rollback. check-deploy.test.mjs tests it against local servers. Node built-ins only:
// this job runs nothing installed from npm or Composer (R43).
import console from 'node:console';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { RELEASE_ID_PATTERN } from './build-release.mjs';

const ENVIRONMENTS = ['test', 'production'];
const CHECK_FILE = '/.well-known/chapelcore-check.txt';
/** An origin no environment may ever allow. */
const FOREIGN_ORIGIN = 'https://example.com';

const POLL_INTERVAL_MS = 5000;
const POLL_TIMEOUT_MS = 180_000;
const REQUEST_TIMEOUT_MS = 10_000;

const USAGE = `Usage: check-deploy.mjs poll <release-id> [--interval-ms N] [--timeout-ms N]
       check-deploy.mjs poll-gone <release-id> [--interval-ms N] [--timeout-ms N]
       check-deploy.mjs verify <release-id> --env test|production
Reads CHAPELCORE_API_BASE (all commands) and CHAPELCORE_SITE_URL (verify).`;

/** A wrong call (not a failed check): main() prints the usage and exits 2. */
class UsageError extends Error {}

function requireId(id) {
  if (typeof id !== 'string' || !RELEASE_ID_PATTERN.test(id)) {
    throw new UsageError(`${quote(id)} is not a release id (like 20261210T181500Z-a32ece2f1c3b)`);
  }
}

/**
 * Text that came from a server, made safe to print: quoted, on one line, cut short, and with
 * `#` escaped so it can't form a `##[command]` for the workflow log (a `::command` only works
 * at the start of a line, and every line this script prints starts with its own text).
 */
function quote(text) {
  return JSON.stringify(String(text).slice(0, 200)).replace(/#/g, () => '\\' + 'u0023');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withoutTrailingSlash(url) {
  return url.replace(/\/+$/, '');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * One request that never throws and never follows a redirect: the answer is a status, a text
 * and headers, or `{ error }` (nothing listening, a dropped connection, a timeout).
 */
async function request(url, { method = 'GET', headers = {}, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  try {
    const response = await fetch(url, {
      method,
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: response.status, headers: response.headers, text: await response.text() };
  } catch (error) {
    const reason =
      error?.name === 'TimeoutError' ? 'timed out' : (error?.cause?.code ?? error?.message);
    return { error: String(reason).slice(0, 100) };
  }
}

/** The `release` a /health answer reports, or null when it isn't a health answer. */
function releaseOf(text) {
  try {
    const release = JSON.parse(text)?.data?.release;
    return typeof release === 'string' ? release : null;
  } catch {
    return null;
  }
}

/**
 * Asks {apiBase}/health every `intervalMs` until the wait is over or `timeoutMs` has passed.
 * `until: 'serving'` is over when the answer is 200 and reports `id` (a 503 that carries the
 * id is a release that started and is unhealthy, so it doesn't count). `until: 'gone'` is over
 * when an answer arrives that doesn't report `id`, whatever its status: a 503 from a
 * placeholder qualifies, a dropped connection doesn't (it proves nothing about which release
 * would answer next). Returns `{ ok, attempts, message }`; `onTry(attempts, what)` sees each try.
 */
export async function pollHealth({
  apiBase,
  id,
  until,
  intervalMs = POLL_INTERVAL_MS,
  timeoutMs = POLL_TIMEOUT_MS,
  requestTimeoutMs = REQUEST_TIMEOUT_MS,
  onTry = () => {},
}) {
  requireId(id);
  const url = `${withoutTrailingSlash(apiBase)}/health`;
  const deadline = Date.now() + timeoutMs;
  let attempts = 0;
  let last = '';
  for (;;) {
    attempts += 1;
    const answer = await request(url, { timeoutMs: requestTimeoutMs });
    if ('error' in answer) {
      last = `no answer (${answer.error})`;
    } else {
      const release = releaseOf(answer.text);
      if (until === 'serving' && answer.status === 200 && release === id) {
        return { ok: true, attempts, message: `release ${id} is serving (try ${attempts})` };
      }
      if (until === 'gone' && release !== id) {
        return { ok: true, attempts, message: `release ${id} no longer answers (try ${attempts})` };
      }
      last = `HTTP ${answer.status}, release ${release === null ? 'none' : quote(release)}`;
    }
    onTry(attempts, last);
    if (Date.now() + intervalMs > deadline) break;
    await sleep(intervalMs);
  }
  const wanted = until === 'serving' ? `release ${id} to serve` : `release ${id} to stop answering`;
  return {
    ok: false,
    attempts,
    message: `gave up waiting for ${wanted} after ${attempts} tries; last answer: ${last}`,
  };
}

/**
 * Checks a deployment from outside and returns `{ problems }`, a list of what is wrong (empty
 * when nothing is). Every check runs, so one run shows everything that needs fixing. `env` is
 * `test` (the site and the admin are ours) or `production` (only the admin is ours; the site
 * root is the old libbynaz.org and must stay untouched, R7).
 */
export async function verifyDeploy({
  apiBase,
  siteUrl,
  env,
  id,
  requestTimeoutMs = REQUEST_TIMEOUT_MS,
}) {
  requireId(id);
  if (!ENVIRONMENTS.includes(env)) {
    throw new UsageError(`--env must be test or production, not ${quote(env)}`);
  }
  // The check file is looked up at each address's root, which is the document root only when
  // the address has no path (the `api.` subdomain layout; the `/api` layout isn't supported).
  for (const [name, address] of [
    ['CHAPELCORE_API_BASE', apiBase],
    ['CHAPELCORE_SITE_URL', siteUrl],
  ]) {
    if (new URL(address).pathname !== '/') {
      throw new UsageError(`verify needs ${name} without a path, such as https://api.example.org`);
    }
  }
  const api = withoutTrailingSlash(apiBase);
  const site = withoutTrailingSlash(siteUrl);
  const siteOrigin = new URL(siteUrl).origin;
  const isTest = env === 'test';

  const apiAnswers = [];
  const askApi = async (url, options) => {
    const answer = await request(url, { timeoutMs: requestTimeoutMs, ...options });
    const origin = options?.headers?.Origin;
    const label = `${options?.method ?? 'GET'} ${new URL(url).pathname}`;
    apiAnswers.push({ label: origin === undefined ? label : `${label} from ${origin}`, answer });
    return answer;
  };
  // A page asked for by two checks (noindex and content) is fetched once.
  const pages = new Map();
  const page = (path) => {
    if (!pages.has(path))
      pages.set(path, request(`${site}${path}`, { timeoutMs: requestTimeoutMs }));
    return pages.get(path);
  };

  const releaseFile = async (path) => {
    const answer = await page(path);
    if ('error' in answer) return [`${path}: no answer (${answer.error})`];
    if (answer.status !== 200) return [`${path}: HTTP ${answer.status}`];
    const found = answer.text.trim();
    return found === id ? [] : [`${path} holds ${quote(found)}, expected ${id}`];
  };

  const adminPage = async () => {
    const answer = await page('/admin/');
    if ('error' in answer) return [`/admin/: no answer (${answer.error})`];
    if (answer.status !== 200) return [`/admin/: HTTP ${answer.status}`];
    const baked = new RegExp(`apiBase["']?\\s*:\\s*["']${escapeRegExp(api)}/?["']`);
    return baked.test(answer.text) ? [] : [`/admin/ does not hold apiBase ${quote(api)}`];
  };

  const cors = async () => {
    const preflight = (origin) =>
      askApi(`${api}/health`, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
      });
    const [own, foreign] = await Promise.all([preflight(siteOrigin), preflight(FOREIGN_ORIGIN)]);
    const problems = [];
    if ('error' in own) {
      problems.push(`CORS preflight from the site: no answer (${own.error})`);
    } else if (own.status < 200 || own.status > 299) {
      problems.push(`CORS preflight from the site origin: HTTP ${own.status}`);
    } else {
      const allowed = own.headers.get('access-control-allow-origin');
      if (allowed !== siteOrigin) {
        problems.push(
          `CORS: the API does not allow the site origin ${siteOrigin} (Access-Control-Allow-Origin: ${allowed === null ? 'none' : quote(allowed)})`,
        );
      }
    }
    if ('error' in foreign) {
      problems.push(`CORS preflight from ${FOREIGN_ORIGIN}: no answer (${foreign.error})`);
    } else {
      // With one allowed origin Laravel sends that origin to every caller, and a browser
      // rejects it for any other page, so only a wildcard or the foreign origin itself is a
      // problem.
      const allowed = foreign.headers.get('access-control-allow-origin');
      if (allowed === '*' || allowed === FOREIGN_ORIGIN) {
        problems.push(
          `CORS: the API allows ${FOREIGN_ORIGIN} (Access-Control-Allow-Origin: ${allowed})`,
        );
      }
    }
    return problems;
  };

  const checkFile = async (label, base, ask) => {
    const answer = await ask(new URL(CHECK_FILE, base).href);
    if ('error' in answer)
      return [`${label} document root: ${CHECK_FILE} no answer (${answer.error})`];
    return answer.status === 200
      ? []
      : [`${label} document root: ${CHECK_FILE} HTTP ${answer.status}`];
  };

  const noindex = async (label, path) => {
    const answer = await page(path);
    if ('error' in answer)
      return [`X-Robots-Tag noindex on ${label} (${path}): no answer (${answer.error})`];
    return /noindex/i.test(answer.headers.get('x-robots-tag') ?? '')
      ? []
      : [`X-Robots-Tag noindex is missing on ${label} (${path})`];
  };

  const oldSite = async () => {
    const answer = await page('/');
    if ('error' in answer) return [`old site (/): no answer (${answer.error})`];
    if (answer.status !== 200) return [`old site (/): HTTP ${answer.status}`];
    return /chapelcore/i.test(answer.text) ? ['old site (/) now looks like a ChapelCore page'] : [];
  };

  const checks = [
    () => releaseFile('/admin/RELEASE'),
    adminPage,
    cors,
    () => askApi(`${api}/health`).then(() => []),
    () => checkFile('API', api, askApi),
  ];
  if (isTest) {
    checks.push(
      () => releaseFile('/RELEASE'),
      () => checkFile('site', site, (url) => request(url, { timeoutMs: requestTimeoutMs })),
      () => noindex('the site', '/'),
      () => noindex('the admin', '/admin/'),
    );
  } else {
    checks.push(oldSite);
  }

  const problems = (await Promise.all(checks.map((check) => check()))).flat();
  for (const { label, answer } of apiAnswers) {
    if (!('error' in answer) && answer.headers.getSetCookie().length > 0) {
      problems.push(`the API set a cookie on ${label}`);
    }
  }
  return { problems };
}

/**
 * Reads `--name value` pairs after the id. A flag the command doesn't take, a repeated flag and
 * a flag without a value are usage errors, so a typo never silently changes what runs.
 */
function parseFlags(command, args) {
  const allowed = command === 'verify' ? ['--env'] : ['--interval-ms', '--timeout-ms'];
  const flags = {};
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i];
    const value = args[i + 1];
    if (!allowed.includes(name) || name in flags || value === undefined) {
      throw new UsageError(`unexpected argument ${quote(name)} for ${command}`);
    }
    flags[name] = value;
  }
  for (const name of ['--interval-ms', '--timeout-ms']) {
    if (name in flags && !/^[1-9][0-9]*$/.test(flags[name])) {
      throw new UsageError(`${name} must be a whole number of milliseconds`);
    }
  }
  return flags;
}

function addressFrom(environ, name) {
  const value = environ[name];
  let url = null;
  try {
    url = new URL(value ?? '');
  } catch {
    // reported below
  }
  if (url === null || !['http:', 'https:'].includes(url.protocol)) {
    throw new UsageError(`${name} must be set to an http(s) address`);
  }
  if (url.username !== '' || url.password !== '') {
    throw new UsageError(`${name} must not hold a user name or password`);
  }
  return value;
}

/** Runs one command; returns the process exit code (0 passed, 1 a check failed, 2 a wrong call). */
export async function main(argv, environ = process.env) {
  try {
    const [command, id, ...rest] = argv;
    if (!['poll', 'poll-gone', 'verify'].includes(command)) {
      throw new UsageError(`unknown command ${quote(command)}`);
    }
    requireId(id);
    const flags = parseFlags(command, rest);
    const apiBase = addressFrom(environ, 'CHAPELCORE_API_BASE');

    if (command === 'verify') {
      const siteUrl = addressFrom(environ, 'CHAPELCORE_SITE_URL');
      const { problems } = await verifyDeploy({ apiBase, siteUrl, env: flags['--env'], id });
      if (problems.length === 0) {
        console.log(`ok: release ${id} on ${flags['--env']} passed every check`);
        return 0;
      }
      console.error(
        `error: release ${id} on ${flags['--env']} failed ${problems.length} check(s):`,
      );
      for (const problem of problems) console.error(`  - ${problem}`);
      return 1;
    }

    const result = await pollHealth({
      apiBase,
      id,
      until: command === 'poll' ? 'serving' : 'gone',
      ...('--interval-ms' in flags && { intervalMs: Number(flags['--interval-ms']) }),
      ...('--timeout-ms' in flags && { timeoutMs: Number(flags['--timeout-ms']) }),
      onTry: (attempts, what) => console.log(`try ${attempts}: ${what}`),
    });
    if (result.ok) {
      console.log(`ok: ${result.message}`);
      return 0;
    }
    console.error(`error: ${result.message}`);
    return 1;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`error: ${error.message}\n${USAGE}`);
    return 2;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
