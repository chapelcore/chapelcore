// check-archive.mjs — check a release archive before it goes to the host.
// Why: the archive is what the server runs, so CI refuses one that holds a symbolic link
// (a link to the build machine's folders would break on the host, R14), a test, a secret or
// a PHPUnit file, one with the wrong modes or owner, one with a file the server needs missing,
// one whose checksum or release id doesn't match, or one whose `artisan` can't start
// (phase-1.md §6.7 "Archive check").
// How it connects: `pnpm deploy:check dist/deploy/<id>.tar.gz` runs main() below. CI's
// `contract` job runs it on the real build from build-release.mjs; check-archive.test.mjs
// tests the pure functions and archives made from fixtures.
import { execFileSync, spawnSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { RELEASE_ID_PATTERN, sha256 } from './build-release.mjs';

const ARTISAN = 'apps/api/laravel/artisan';

/** Files every release must hold. */
const REQUIRED_FILES = [
  'RELEASE',
  'version.json',
  'admin/RELEASE',
  'admin/.htaccess',
  // The admin's icons, and each font's license text, which nuxt.config.ts copies into the build.
  'admin/favicon.ico',
  'admin/favicon.svg',
  'admin/apple-touch-icon.png',
  'admin/site.webmanifest',
  'admin/licenses/fonts/atkinson-hyperlegible-next/OFL.txt',
  'admin/licenses/fonts/cinzel/OFL.txt',
  'admin/licenses/fonts/dm-sans/OFL.txt',
  'admin/licenses/fonts/lora/OFL.txt',
  ARTISAN,
  'apps/api/laravel/vendor/autoload.php',
  'apps/api/laravel/vendor/chapelcore/core/composer.json',
];

/** Files a release with the site needs: its RELEASE, the design page and each font's license text. */
const WEB_FILES = [
  'web/RELEASE',
  // No page links to /design, so a release without it would look whole.
  'web/design/index.html',
  'web/licenses/fonts/atkinson-hyperlegible-next/OFL.txt',
  'web/licenses/fonts/cinzel/OFL.txt',
  'web/licenses/fonts/dm-sans/OFL.txt',
  'web/licenses/fonts/lora/OFL.txt',
];

/** Folders that must hold at least one file: the core's code, which `artisan --version` never loads. */
const REQUIRED_FOLDERS = ['apps/api/laravel/vendor/chapelcore/core/src'];

/**
 * Paths the server makes into links (phase-1.md §10) or fills from `shared/`: a real file or
 * folder there would turn `ln -sfn` into a link inside it.
 */
const SERVER_LINKS = [
  'api',
  'apps/api/laravel/.env',
  'apps/api/laravel/storage',
  'apps/api/laravel/public/.well-known',
  'web/admin',
  'web/.well-known',
];

/** Laravel's cached files, which would bake the build machine's settings into the release. */
const CACHED_CONFIG =
  /^apps\/api\/laravel\/bootstrap\/cache\/(config|events|routes(-[a-z0-9]+)?)\.php$/;

/** GNU tar reads options from this variable; an empty one keeps the output what we expect. */
const TAR_ENV = { ...process.env, TAR_OPTIONS: '' };

/** One line of `tar -tvzf`: type, permissions, owner/group, size, date, time, name. */
const LINE = /^(.)([rwxsStT-]{9}) (\S+) +\d+ \d{4}-\d{2}-\d{2} \d{2}:\d{2} (.+)$/;

/**
 * The permissions of a listing's `rwxr-xr-x` as octal digits; setuid, setgid and sticky add a
 * leading digit, so they never pass as an ordinary 755.
 *
 * @param {string} text nine characters
 */
function octal(text) {
  const digit = (offset) =>
    (text[offset] === 'r' ? 4 : 0) +
    (text[offset + 1] === 'w' ? 2 : 0) +
    ('xst'.includes(text[offset + 2]) ? 1 : 0);
  const special =
    (/[sS]/.test(text[2]) ? 4 : 0) +
    (/[sS]/.test(text[5]) ? 2 : 0) +
    (/[tT]/.test(text[8]) ? 1 : 0);
  return `${special > 0 ? String(special) : ''}${String(digit(0))}${String(digit(3))}${String(digit(6))}`;
}

/**
 * Read `tar -tvzf` output.
 *
 * @param {string} output
 * @returns {{ type: string, permissions: string, owner: string, path: string, link: string | null }[]}
 */
export function parseListing(output) {
  return output
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => {
      const found = LINE.exec(line);
      if (found === null) {
        throw new Error(`Unexpected line from tar: ${line}`);
      }
      const [, type, permissions, owner, name] = found;
      const [named, target = null] = type === 'l' ? name.split(' -> ') : [name];
      return {
        type,
        permissions: octal(permissions),
        owner,
        path: named === '.' || named === './' ? '' : named.replace(/^\.\//, '').replace(/\/$/, ''),
        link: target,
      };
    });
}

/**
 * Why a path may not be in a release, or null.
 *
 * @param {string} path
 */
function forbidden(path) {
  const segments = path.split('/');
  const isApp = path.startsWith('apps/api/laravel/');
  if (path.startsWith('/') || segments.includes('..')) {
    return 'a path outside the release';
  }
  if (SERVER_LINKS.includes(path) || SERVER_LINKS.some((link) => path.startsWith(`${link}/`))) {
    return 'a path the server makes into a link';
  }
  if (CACHED_CONFIG.test(path)) {
    return 'a cached Laravel file';
  }
  if (segments.some((s) => s === '.env' || s.startsWith('.env.'))) {
    return 'an .env file';
  }
  if (segments.includes('node_modules') || segments.includes('.git') || segments[0] === 'dist') {
    return 'build or version-control folders';
  }
  if (isApp && (segments[3] === 'tests' || segments[3] === 'storage')) {
    return `the API's ${segments[3]} folder`;
  }
  if (path.toLowerCase().includes('phpunit')) {
    return 'PHPUnit, a dev package';
  }
  return null;
}

/**
 * Everything wrong with a release's file list, as sentences.
 *
 * @param {ReturnType<typeof parseListing>} entries
 * @returns {string[]}
 */
export function archiveProblems(entries) {
  const problems = [];
  for (const { type, permissions, owner, path, link } of entries) {
    const shown = path === '' ? '.' : path;
    if (type === 'l') {
      problems.push(`symbolic link: ${shown} -> ${link ?? '?'}`);
      continue;
    }
    if (type === 'h') {
      problems.push(`hard link: ${shown}`);
      continue;
    }
    if (type !== 'd' && type !== '-') {
      problems.push(`special file (type ${type}): ${shown}`);
      continue;
    }
    const why = forbidden(path);
    if (why !== null) {
      problems.push(`${shown} must not be in a release: ${why}`);
      continue;
    }
    const wanted = type === 'd' || path === ARTISAN ? '755' : '644';
    if (permissions !== wanted) {
      problems.push(`${shown} has mode ${permissions}, expected ${wanted}`);
    }
    if (owner !== '0/0') {
      problems.push(`${shown} is owned by ${owner}, expected 0/0`);
    }
  }

  const files = new Set(entries.filter((e) => e.type === '-').map((e) => e.path));
  const needed = [...REQUIRED_FILES];
  if (entries.some((e) => e.path === 'web' || e.path.startsWith('web/'))) {
    needed.push(...WEB_FILES);
  }
  for (const path of needed) {
    if (!files.has(path)) {
      problems.push(`missing file: ${path}`);
    }
  }
  for (const folder of REQUIRED_FOLDERS) {
    if (![...files].some((file) => file.startsWith(`${folder}/`))) {
      problems.push(`missing files under: ${folder}`);
    }
  }
  return problems;
}

/** A PHP check that hangs (a provider waiting on the network, say) must not hold up the job. */
const PHP_TIMEOUT_MS = 60_000;

/**
 * The outcome of a PHP run: whether it succeeded, and what it said.
 *
 * @param {import('node:child_process').SpawnSyncReturns<string>} result
 */
function phpResult(result) {
  const said = `${result.stdout}${result.stderr}`.trim();
  const output =
    said || (result.signal ? `stopped by ${result.signal}` : (result.error?.message ?? ''));
  return { ok: result.status === 0, output };
}

/**
 * Load the core through the release's own autoloader. `artisan --version` never touches a
 * core class (the container builds them lazily), so a release whose core was copied wrongly
 * would still pass it and fail on the first request.
 *
 * @param {string} releaseDir
 */
export function runCoreAutoloadCheck(releaseDir) {
  const code =
    'require $argv[1]; exit(class_exists(\\ChapelCore\\Core\\Health\\HealthService::class) ? 0 : 1);';
  const result = spawnSync(
    'php',
    ['-r', code, join(releaseDir, 'apps/api/laravel/vendor/autoload.php')],
    { encoding: 'utf8', timeout: PHP_TIMEOUT_MS },
  );
  const phpResultValue = phpResult(result);
  return phpResultValue.ok
    ? phpResultValue
    : {
        ok: false,
        output:
          phpResultValue.output ||
          'the autoloader does not find ChapelCore\\Core\\Health\\HealthService',
      };
}

/**
 * Whether Composer installed the release without dev packages, from its own record.
 *
 * @param {string} releaseDir
 * @returns {string | null} a problem, or null
 */
function devPackageProblem(releaseDir) {
  const file = join(releaseDir, 'apps/api/laravel/vendor/composer/installed.json');
  if (!existsSync(file)) {
    return 'vendor/composer/installed.json is missing';
  }
  /** @type {{ dev?: unknown, 'dev-package-names'?: unknown }} */
  const installed = JSON.parse(readFileSync(file, 'utf8'));
  const names = installed['dev-package-names'];
  return installed.dev === false && Array.isArray(names) && names.length === 0
    ? null
    : 'vendor/composer/installed.json records dev packages: the release was not installed with --no-dev';
}

/**
 * Run `artisan --version` from an unpacked release, the way the host will, but with a
 * storage folder of its own: the release has no storage link until the server makes it.
 *
 * @param {string} releaseDir
 * @returns {{ ok: boolean, output: string }}
 */
export function runArtisanVersion(releaseDir) {
  const storage = mkdtempSync(join(tmpdir(), 'chapelcore-storage-'));
  try {
    const result = spawnSync('php', [join(releaseDir, ARTISAN), '--version'], {
      encoding: 'utf8',
      env: { ...process.env, LARAVEL_STORAGE_PATH: storage },
      timeout: PHP_TIMEOUT_MS,
    });
    return phpResult(result);
  } finally {
    rmSync(storage, { recursive: true, force: true });
  }
}

/**
 * The checksum problem of an archive, or null: `checksums.sha256` next to it must list it with
 * its real SHA-256.
 *
 * @param {string} archive
 */
function checksumProblem(archive) {
  const file = join(dirname(archive), 'checksums.sha256');
  if (!existsSync(file)) {
    return 'checksums.sha256 is missing next to the archive';
  }
  const line = readFileSync(file, 'utf8')
    .split('\n')
    .find((l) => l.endsWith(`  ${basename(archive)}`));
  if (line === undefined) {
    return `checksums.sha256 has no checksum for ${basename(archive)}`;
  }
  return line.startsWith(`${sha256(archive)}  `)
    ? null
    : `checksum mismatch: ${basename(archive)} is not what checksums.sha256 lists`;
}

/**
 * Check an archive. The unpacking checks (RELEASE files, artisan) run only when nothing before
 * them failed, so a bad archive is never unpacked and run.
 *
 * @param {string} archive
 * @param {{ artisan?: boolean }} [options] `artisan: false` skips running PHP
 * @returns {string[]} the problems; empty when the archive is good
 */
export function checkArchive(archive, { artisan = true } = {}) {
  const problems = [];
  const id = basename(archive).replace(/\.tar\.gz$/, '');
  if (!RELEASE_ID_PATTERN.test(id)) {
    problems.push(`${basename(archive)} is not named <release id>.tar.gz`);
  }
  const checksum = checksumProblem(archive);
  if (checksum !== null) {
    problems.push(checksum);
  }

  try {
    const listing = execFileSync('tar', ['--numeric-owner', '-tvzf', archive], {
      encoding: 'utf8',
      env: TAR_ENV,
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    problems.push(...archiveProblems(parseListing(listing)));
  } catch (error) {
    problems.push(
      `tar could not read the archive: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (problems.length > 0) {
    return problems;
  }

  const unpacked = mkdtempSync(join(tmpdir(), 'chapelcore-archive-'));
  try {
    execFileSync('tar', ['-xzf', archive, '-C', unpacked], { env: TAR_ENV });
    for (const file of ['RELEASE', 'admin/RELEASE', 'web/RELEASE']) {
      if (existsSync(join(unpacked, file))) {
        const content = readFileSync(join(unpacked, file), 'utf8').trim();
        if (content !== id) {
          problems.push(`${file} says ${content}, but the file name says ${id}`);
        }
      }
    }
    const dev = devPackageProblem(unpacked);
    if (dev !== null) {
      problems.push(dev);
    }
    if (artisan) {
      const version = runArtisanVersion(unpacked);
      if (!version.ok) {
        problems.push(`artisan --version failed in the unpacked archive: ${version.output}`);
      }
      const core = runCoreAutoloadCheck(unpacked);
      if (!core.ok) {
        problems.push(`the core does not load from the unpacked archive: ${core.output}`);
      }
    }
  } finally {
    rmSync(unpacked, { recursive: true, force: true });
  }
  return problems;
}

/** @param {string[]} argv */
function main(argv) {
  const [archive, ...extra] = argv;
  if (archive === undefined || extra.length > 0) {
    throw new Error('Usage: check-archive.mjs <path to the .tar.gz>');
  }
  const problems = checkArchive(archive);
  if (problems.length > 0) {
    console.error(`${archive} is not fit to deploy:\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }
  console.log(`${basename(archive)}: checksum, contents, modes and artisan all check out.`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`check-archive: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
