// build-release.test.mjs — unit tests for scripts/deploy/build-release.mjs.
// Why: the release archive is what the server runs, so every rule about what goes into it
// (only tracked files, no tests or secrets, no symlinks, fixed modes, the release id files,
// the noindex files on test) is checked here with small fixture folders, without Composer or
// Nuxt. The full build runs in CI on every PR (phase-1.md §6.7, §7 "Deploy scripts").
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`) in CI's
// `test-js` job. The archive check (check-archive.test.mjs) tests the same archives from the
// outside.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  RELEASE_ID_PATTERN,
  assembleRelease,
  assertNoSymlinks,
  buildFrontends,
  copyTracked,
  createArchive,
  dirtyPaths,
  dropVendorBin,
  findSymlinks,
  isApiFileExcluded,
  parseLsFiles,
  parseSettings,
  releaseIdFor,
  replacePathPackages,
  trackedFiles,
  writeChecksums,
} from './build-release.mjs';

const ID = '20261210T181500Z-a32ece2f1c3b';

/** A fresh temporary folder, removed when the test ends. */
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'chapelcore-build-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

/** Write files (path → content) under a folder, making the folders on the way. */
function put(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

/** Every file and folder under `root`, as sorted relative paths (folders end with `/`). */
function tree(root, at = '') {
  const found = [];
  for (const entry of readdirSync(join(root, at), { withFileTypes: true })) {
    const path = `${at}${entry.name}`;
    found.push(entry.isDirectory() ? `${path}/` : path);
    if (entry.isDirectory()) {
      found.push(...tree(root, `${path}/`));
    }
  }
  return found.sort();
}

/** The permission bits of a path, as an octal string such as '755'. */
const mode = (path) => (lstatSync(path).mode & 0o777).toString(8);

// ── Settings ────────────────────────────────────────────────────────────────

const ENV = { CHAPELCORE_API_BASE: 'https://api.test.example.org' };

test('settings: the environment, the API address, the site name and the web switch', () => {
  assert.deepEqual(
    parseSettings(['--env', 'test'], {
      ...ENV,
      CHAPELCORE_SITE_NAME: 'Libby Church',
      CHAPELCORE_DEPLOY_WEB: 'true',
      RELEASE_ID: ID,
    }),
    {
      target: 'test',
      apiBase: 'https://api.test.example.org',
      siteName: 'Libby Church',
      siteLogo: null,
      deployWeb: true,
      releaseId: ID,
    },
  );
});

test('settings: the site is built only when CHAPELCORE_DEPLOY_WEB is "true"', () => {
  assert.equal(parseSettings(['--env', 'production'], ENV).deployWeb, false);
  assert.equal(
    parseSettings(['--env', 'production'], { ...ENV, CHAPELCORE_DEPLOY_WEB: 'false' }).deployWeb,
    false,
  );
  assert.throws(
    () => parseSettings(['--env', 'test'], { ...ENV, CHAPELCORE_DEPLOY_WEB: 'yes' }),
    /CHAPELCORE_DEPLOY_WEB/,
  );
});

test('settings: no release id is null (the build then makes one), a bad one is refused', () => {
  assert.equal(parseSettings(['--env', 'test'], ENV).releaseId, null);
  for (const bad of [
    '',
    'latest',
    '2026121T181500Z-a32ece2f1c3b',
    '20261210T181500Z-A32ECE2F1C3B',
    `${ID}\n`,
    `${ID}/..`,
  ]) {
    assert.throws(
      () => parseSettings(['--env', 'test'], { ...ENV, RELEASE_ID: bad }),
      /RELEASE_ID/,
      JSON.stringify(bad),
    );
  }
});

test('settings: --env is required and must be test or production', () => {
  assert.throws(() => parseSettings([], ENV), /--env/);
  assert.throws(() => parseSettings(['--env'], ENV), /--env/);
  assert.throws(() => parseSettings(['--env', 'staging'], ENV), /--env/);
  assert.throws(() => parseSettings(['--env', 'test', '--other'], ENV), /--other/);
});

test('settings: the API address is required', () => {
  assert.throws(() => parseSettings(['--env', 'test'], {}), /CHAPELCORE_API_BASE/);
  assert.throws(
    () => parseSettings(['--env', 'test'], { CHAPELCORE_API_BASE: '  ' }),
    /CHAPELCORE_API_BASE/,
  );
});

test('settings: a blank site name or logo is none', () => {
  const settings = parseSettings(['--env', 'test'], {
    ...ENV,
    CHAPELCORE_SITE_NAME: '  ',
    CHAPELCORE_SITE_LOGO: '  ',
  });
  assert.equal(settings.siteName, null);
  assert.equal(settings.siteLogo, null);
});

const LIBBY = 'Libby Church of the Nazarene';

test('settings: the one logo is libby, and any other value stops the build', () => {
  const env = { ...ENV, CHAPELCORE_SITE_NAME: LIBBY };
  assert.equal(
    parseSettings(['--env', 'test'], { ...env, CHAPELCORE_SITE_LOGO: ' libby ' }).siteLogo,
    'libby',
  );
  for (const bad of ['Libby', 'libyb', 'true', 'none', 'libby,libby', 'constructor']) {
    assert.throws(
      () => parseSettings(['--env', 'test'], { ...env, CHAPELCORE_SITE_LOGO: bad }),
      /CHAPELCORE_SITE_LOGO/,
      bad,
    );
  }
});

test("settings: Libby's logo builds only beside Libby's name", () => {
  for (const name of [undefined, '', 'ChapelCore', 'E2E Test Church', 'Libby Church']) {
    assert.throws(
      () =>
        parseSettings(['--env', 'test'], {
          ...ENV,
          CHAPELCORE_SITE_NAME: name,
          CHAPELCORE_SITE_LOGO: 'libby',
        }),
      /CHAPELCORE_SITE_NAME/,
      JSON.stringify(name),
    );
  }
});

/** Stands in for the Nuxt build: records what each app was given. */
function builds(settings) {
  const calls = [];
  const folders = buildFrontends(settings, (app, pkg, given) => {
    calls.push({ app, pkg, given });
    return `${app}/public`;
  });
  return { calls, folders };
}

test('frontends: the admin and the site are given the address, the name and the logo', () => {
  const { calls, folders } = builds({
    apiBase: '/api',
    siteName: LIBBY,
    siteLogo: 'libby',
    deployWeb: true,
  });
  const given = {
    CHAPELCORE_API_BASE: '/api',
    CHAPELCORE_SITE_NAME: LIBBY,
    CHAPELCORE_SITE_LOGO: 'libby',
  };
  assert.deepEqual(calls, [
    { app: 'admin/nuxt', pkg: '@chapelcore/admin', given },
    { app: 'web/nuxt', pkg: '@chapelcore/web', given },
  ]);
  assert.deepEqual(folders, { adminDir: 'admin/nuxt/public', webDir: 'web/nuxt/public' });
});

test('frontends: without the site only the admin is built; no name or logo is set as empty', () => {
  const { calls, folders } = builds({
    apiBase: '/api',
    siteName: null,
    siteLogo: null,
    deployWeb: false,
  });
  // empty rather than absent: an app's own .env never replaces a variable that is set
  assert.deepEqual(calls, [
    {
      app: 'admin/nuxt',
      pkg: '@chapelcore/admin',
      given: {
        CHAPELCORE_API_BASE: '/api',
        CHAPELCORE_SITE_NAME: '',
        CHAPELCORE_SITE_LOGO: '',
      },
    },
  ]);
  assert.equal(folders.webDir, null);
});

test('turbo: the build task passes every setting a release gives the apps', () => {
  // Turborepo hides a variable that isn't listed, so `pnpm build` would ignore it
  // turbo.json may hold whole-line comments, which JSON.parse refuses
  const source = readFileSync(new URL('../../turbo.json', import.meta.url), 'utf8');
  const turbo = JSON.parse(source.replace(/^\s*\/\/.*$/gm, ''));
  const [admin] = builds({
    apiBase: '/api',
    siteName: null,
    siteLogo: null,
    deployWeb: false,
  }).calls;
  for (const name of Object.keys(admin.given)) {
    assert.ok(turbo.tasks.build.env.includes(name), name);
  }
});

// ── Release ids ─────────────────────────────────────────────────────────────

test('release id: the UTC time and the 12-character commit', () => {
  const id = releaseIdFor(new Date('2026-12-10T18:15:00.789Z'), 'a32ece2f1c3b');
  assert.equal(id, ID);
  assert.match(id, RELEASE_ID_PATTERN);
});

test('release id: a commit that is not 12 lowercase hex characters is refused', () => {
  const when = new Date('2026-12-10T18:15:00Z');
  for (const bad of ['a32ece2', 'a32ece2f1c3b0', 'A32ECE2F1C3B', 'a32ece2f1c3g', '']) {
    assert.throws(() => releaseIdFor(when, bad), /commit/, bad);
  }
});

// ── Tracked files ───────────────────────────────────────────────────────────

test('git ls-files output: modes and paths, including paths with spaces', () => {
  const sha = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';
  const output = `100644 ${sha} 0\ta/b.txt\x00100755 ${sha} 0\ta/run me\x00`;
  assert.deepEqual(parseLsFiles(output), [
    { mode: '100644', path: 'a/b.txt' },
    { mode: '100755', path: 'a/run me' },
  ]);
  assert.deepEqual(parseLsFiles(''), []);
});

/** A temporary git repository with some tracked, some untracked and some ignored files. */
function repository(t) {
  const repo = scratch(t);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { stdio: 'pipe' });
  git('init', '--quiet');
  put(repo, {
    '.gitignore': 'ignored.txt\n',
    'apps/api/laravel/artisan': '#!/usr/bin/env php\n',
    'apps/api/laravel/app/Thing.php': '<?php\n',
    'apps/api/laravel/.env': 'SECRET=1\n',
    'apps/api/laravel/ignored.txt': 'ignored\n',
    'apps/api/laravel/local-notes.txt': 'untracked\n',
    'libs/php/native/core/composer.json': '{}\n',
    'README.md': 'not in any copied folder\n',
  });
  chmodSync(join(repo, 'apps/api/laravel/artisan'), 0o755);
  git(
    'add',
    '.gitignore',
    'apps/api/laravel/artisan',
    'apps/api/laravel/app/Thing.php',
    'libs',
    'README.md',
  );
  return repo;
}

test('tracked files: only what git tracks, only in the asked folders', (t) => {
  const repo = repository(t);
  const files = trackedFiles(repo, ['apps/api/laravel', 'libs/php/native/core']);
  assert.deepEqual(files.map((file) => file.path).sort(), [
    'apps/api/laravel/app/Thing.php',
    'apps/api/laravel/artisan',
    'libs/php/native/core/composer.json',
  ]);
});

test('copy: an untracked, an ignored and a secret file are not copied; git decides what is executable', (t) => {
  const repo = repository(t);
  const stage = join(scratch(t), 'stage');
  const executables = copyTracked(
    repo,
    trackedFiles(repo, ['apps/api/laravel', 'libs/php/native/core']),
    stage,
  );
  assert.deepEqual(tree(stage), [
    'apps/',
    'apps/api/',
    'apps/api/laravel/',
    'apps/api/laravel/app/',
    'apps/api/laravel/app/Thing.php',
    'apps/api/laravel/artisan',
    'libs/',
    'libs/php/',
    'libs/php/native/',
    'libs/php/native/core/',
    'libs/php/native/core/composer.json',
  ]);
  assert.deepEqual([...executables], ['apps/api/laravel/artisan']);
});

test('copy: a tracked symlink is refused', (t) => {
  const repo = repository(t);
  symlinkSync('artisan', join(repo, 'apps/api/laravel/link'));
  execFileSync('git', ['-C', repo, 'add', 'apps/api/laravel/link']);
  const files = trackedFiles(repo, ['apps/api/laravel']);
  assert.throws(
    () => copyTracked(repo, files, join(scratch(t), 'stage')),
    /apps\/api\/laravel\/link/,
  );
});

test('copy: a tracked file that is a link in the working tree is refused, not followed', (t) => {
  const repo = repository(t);
  const file = join(repo, 'apps/api/laravel/app/Thing.php');
  rmSync(file);
  symlinkSync('/etc/hostname', file);
  const files = trackedFiles(repo, ['apps/api/laravel']);
  assert.throws(
    () => copyTracked(repo, files, join(scratch(t), 'stage')),
    /app\/Thing\.php is not a regular file/,
  );
});

test('working tree: what no commit holds under the built folders is reported', (t) => {
  const repo = repository(t);
  const git = (...args) =>
    execFileSync('git', [
      '-C',
      repo,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.org',
      ...args,
    ]);
  git('commit', '-q', '-m', 'first');
  // the secret and the untracked note are still there, but only the note is "git doesn't know"
  assert.deepEqual(dirtyPaths(repo, ['apps', 'libs']), [
    'apps/api/laravel/.env',
    'apps/api/laravel/local-notes.txt',
  ]);
  rmSync(join(repo, 'apps/api/laravel/.env'));
  rmSync(join(repo, 'apps/api/laravel/local-notes.txt'));
  assert.deepEqual(dirtyPaths(repo, ['apps', 'libs']), []);
  writeFileSync(join(repo, 'libs/php/native/core/composer.json'), '{"changed":true}\n');
  assert.deepEqual(dirtyPaths(repo, ['apps', 'libs']), ['libs/php/native/core/composer.json']);
});

test('copy: a path that climbs out of the folder is refused', (t) => {
  const repo = scratch(t);
  assert.throws(
    () =>
      copyTracked(repo, [{ mode: '100644', path: '../outside.txt' }], join(scratch(t), 'stage')),
    /outside/,
  );
});

// ── What the API's release leaves out ───────────────────────────────────────

test('api files: the tests, the storage folder, tool configuration and every .env stay out', () => {
  for (const out of [
    'tests/Feature/HealthTest.php',
    'storage/logs/.gitignore',
    'phpunit.xml',
    'phpstan.neon',
    'pint.json',
    '.env',
    '.env.example',
    '.env.production',
  ]) {
    assert.equal(isApiFileExcluded(out), true, out);
  }
  for (const kept of [
    'artisan',
    'app/Http/Controller.php',
    'bootstrap/cache/.gitignore',
    'composer.json',
    'composer.lock',
    'config/chapelcore.php',
    'public/index.php',
    'public/.htaccess',
    'vendor/laravel/framework/tests-helper.php',
    'app/Tests/Thing.php',
  ]) {
    assert.equal(isApiFileExcluded(kept), false, kept);
  }
});

// ── Symlinks ────────────────────────────────────────────────────────────────

test('symlinks: found anywhere in a folder, including a link to a folder and a dangling one', (t) => {
  const root = scratch(t);
  put(root, { 'real/file.txt': 'x', 'real/inner/file.txt': 'x' });
  symlinkSync('real', join(root, 'folder-link'));
  symlinkSync('missing', join(root, 'real/inner/dangling'));
  assert.deepEqual(findSymlinks(root).sort(), ['folder-link', 'real/inner/dangling']);
  assert.throws(() => {
    assertNoSymlinks(root);
  }, /folder-link[\s\S]*real\/inner\/dangling/);
});

test('symlinks: a folder without links passes', (t) => {
  const root = scratch(t);
  put(root, { 'a/b.txt': 'x' });
  assert.deepEqual(findSymlinks(root), []);
  assertNoSymlinks(root);
});

// ── The vendor folder ───────────────────────────────────────────────────────

/** A vendor folder the way `composer install` leaves it: the core is a link to the source. */
function vendorWithCoreLink(t) {
  const root = scratch(t);
  put(root, {
    'libs/php/native/core/composer.json': '{"name":"chapelcore/core"}\n',
    'libs/php/native/core/composer.lock': '{}\n',
    'libs/php/native/core/phpunit.xml': '<phpunit/>\n',
    'libs/php/native/core/src/Thing.php': '<?php\n',
    'libs/php/native/core/src/Model/Other.php': '<?php\n',
    'libs/php/native/core/tests/ThingTest.php': '<?php\n',
    'libs/php/native/core/vendor/phpunit/phpunit/phpunit': 'dev tool\n',
    'apps/api/laravel/vendor/laravel/framework/composer.json': '{}\n',
    'apps/api/laravel/vendor/bin/carbon': 'proxy\n',
    'apps/api/laravel/vendor/bin/carbon.bat': 'proxy\n',
  });
  const vendor = join(root, 'apps/api/laravel/vendor');
  mkdirSync(join(vendor, 'chapelcore'));
  symlinkSync('../../../../../libs/php/native/core/', join(vendor, 'chapelcore/core'));
  return vendor;
}

test('path packages: the core link becomes a copy of composer.json and src/ only', (t) => {
  const vendor = vendorWithCoreLink(t);
  replacePathPackages(vendor);
  assert.equal(lstatSync(join(vendor, 'chapelcore/core')).isSymbolicLink(), false);
  assert.deepEqual(tree(join(vendor, 'chapelcore/core')), [
    'composer.json',
    'src/',
    'src/Model/',
    'src/Model/Other.php',
    'src/Thing.php',
  ]);
  assert.equal(
    readFileSync(join(vendor, 'chapelcore/core/composer.json'), 'utf8'),
    '{"name":"chapelcore/core"}\n',
  );
  assertNoSymlinks(vendor);
});

test('path packages: a link to a package with no runtime list is refused, not copied whole', (t) => {
  const vendor = vendorWithCoreLink(t);
  symlinkSync('../../../../../libs/php/native/core/', join(vendor, 'chapelcore/other'));
  assert.throws(() => {
    replacePathPackages(vendor);
  }, /chapelcore\/other/);
});

test('path packages: a real folder in vendor/chapelcore is left alone', (t) => {
  const vendor = vendorWithCoreLink(t);
  rmSync(join(vendor, 'chapelcore/core'));
  put(vendor, { 'chapelcore/core/composer.json': '{}\n', 'chapelcore/core/extra.txt': 'kept\n' });
  replacePathPackages(vendor);
  assert.equal(existsSync(join(vendor, 'chapelcore/core/extra.txt')), true);
});

test('vendor/bin: dropped, the packages themselves stay', (t) => {
  const vendor = vendorWithCoreLink(t);
  dropVendorBin(vendor);
  assert.equal(existsSync(join(vendor, 'bin')), false);
  assert.equal(existsSync(join(vendor, 'laravel/framework/composer.json')), true);
  dropVendorBin(vendor); // no vendor/bin any more: still fine
});

// ── Assembling the release ──────────────────────────────────────────────────

/** A staged API (as after `composer install`), the two frontends' builds and version.json. */
function inputs(t) {
  const root = scratch(t);
  put(root, {
    'stage/apps/api/laravel/artisan': '#!/usr/bin/env php\n',
    'stage/apps/api/laravel/app/Thing.php': '<?php\n',
    'stage/apps/api/laravel/bootstrap/cache/.gitignore': '*\n',
    'stage/apps/api/laravel/bootstrap/cache/packages.php': '<?php return [];\n',
    'stage/apps/api/laravel/public/index.php': '<?php\n',
    'stage/apps/api/laravel/vendor/autoload.php': '<?php\n',
    'stage/apps/api/laravel/vendor/chapelcore/core/composer.json': '{}\n',
    'stage/apps/api/laravel/vendor/chapelcore/core/src/Thing.php': '<?php\n',
    'stage/apps/api/laravel/.env': 'SECRET=1\n',
    'stage/apps/api/laravel/.env.example': 'APP_NAME=x\n',
    'stage/apps/api/laravel/tests/Feature/HealthTest.php': '<?php\n',
    'stage/apps/api/laravel/phpunit.xml': '<phpunit/>\n',
    'stage/apps/api/laravel/storage/logs/.gitignore': '*\n',
    'admin-build/index.html': '<html>admin</html>\n',
    'admin-build/_nuxt/app.js': 'admin\n',
    'web-build/index.html': '<html>web</html>\n',
    'web-build/_nuxt/site.js': 'web\n',
    'version.json': '{"version":"0.1.0","codename":null}\n',
  });
  return {
    stageDir: join(root, 'stage'),
    adminDir: join(root, 'admin-build'),
    webDir: join(root, 'web-build'),
    versionFile: join(root, 'version.json'),
    executables: new Set(['apps/api/laravel/artisan']),
    out: join(root, 'release'),
    releaseId: ID,
  };
}

test('release: the API without its tests, storage and secrets, plus version.json and RELEASE', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'production', webDir: null });
  assert.deepEqual(tree(input.out), [
    'RELEASE',
    'admin/',
    'admin/.htaccess',
    'admin/RELEASE',
    'admin/_nuxt/',
    'admin/_nuxt/app.js',
    'admin/index.html',
    'apps/',
    'apps/api/',
    'apps/api/laravel/',
    'apps/api/laravel/app/',
    'apps/api/laravel/app/Thing.php',
    'apps/api/laravel/artisan',
    'apps/api/laravel/bootstrap/',
    'apps/api/laravel/bootstrap/cache/',
    'apps/api/laravel/bootstrap/cache/.gitignore',
    'apps/api/laravel/bootstrap/cache/packages.php',
    'apps/api/laravel/public/',
    'apps/api/laravel/public/index.php',
    'apps/api/laravel/vendor/',
    'apps/api/laravel/vendor/autoload.php',
    'apps/api/laravel/vendor/chapelcore/',
    'apps/api/laravel/vendor/chapelcore/core/',
    'apps/api/laravel/vendor/chapelcore/core/composer.json',
    'apps/api/laravel/vendor/chapelcore/core/src/',
    'apps/api/laravel/vendor/chapelcore/core/src/Thing.php',
    'version.json',
  ]);
  assert.equal(
    readFileSync(join(input.out, 'version.json'), 'utf8'),
    '{"version":"0.1.0","codename":null}\n',
  );
});

test('release: the id is in RELEASE and admin/RELEASE, with one newline and no BOM', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'production', webDir: null });
  for (const file of ['RELEASE', 'admin/RELEASE']) {
    assert.equal(readFileSync(join(input.out, file), 'utf8'), `${ID}\n`, file);
  }
});

test('release: web/ exists only when asked, with its own RELEASE', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'production', webDir: null });
  assert.equal(existsSync(join(input.out, 'web')), false);

  const withWeb = inputs(t);
  assembleRelease({ ...withWeb, target: 'production' });
  assert.equal(readFileSync(join(withWeb.out, 'web/RELEASE'), 'utf8'), `${ID}\n`);
  assert.equal(existsSync(join(withWeb.out, 'web/index.html')), true);
  assert.equal(existsSync(join(withWeb.out, 'web/_nuxt/site.js')), true);
});

test('release: the admin says noindex in every environment', (t) => {
  for (const target of ['test', 'production']) {
    const input = inputs(t);
    assembleRelease({ ...input, target, webDir: null });
    assert.match(
      readFileSync(join(input.out, 'admin/.htaccess'), 'utf8'),
      /Header always set X-Robots-Tag "noindex"/,
      target,
    );
  }
});

test('release: on test the site and the API also say noindex and disallow robots', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'test' });
  assert.match(
    readFileSync(join(input.out, 'web/.htaccess'), 'utf8'),
    /Header always set X-Robots-Tag "noindex"/,
  );
  for (const robots of ['web/robots.txt', 'apps/api/laravel/public/robots.txt']) {
    assert.equal(
      readFileSync(join(input.out, robots), 'utf8'),
      'User-agent: *\nDisallow: /\n',
      robots,
    );
  }
});

test('release: on production neither the site nor the API gets a noindex or robots file', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'production' });
  for (const absent of ['web/.htaccess', 'web/robots.txt', 'apps/api/laravel/public/robots.txt']) {
    assert.equal(existsSync(join(input.out, absent)), false, absent);
  }
});

test('release: a frontend build that already has its own .htaccess or RELEASE is refused, not overwritten', (t) => {
  for (const file of ['.htaccess', 'RELEASE']) {
    const input = inputs(t);
    put(input.adminDir, { [file]: 'from the build\n' });
    assert.throws(
      () => {
        assembleRelease({ ...input, target: 'test' });
      },
      new RegExp(`admin.*${file}`),
      file,
    );
  }
});

test('release: a symlink anywhere in the input is refused, and nothing is left behind', (t) => {
  const input = inputs(t);
  symlinkSync('app.js', join(input.adminDir, '_nuxt/alias.js'));
  assert.throws(() => {
    assembleRelease({ ...input, target: 'test' });
  }, /_nuxt\/alias\.js/);
  assert.equal(existsSync(input.out), false);

  const staged = inputs(t);
  symlinkSync(
    '../../../../../libs/php/native/core',
    join(staged.stageDir, 'apps/api/laravel/vendor/chapelcore/link'),
  );
  assert.throws(() => {
    assembleRelease({ ...staged, target: 'test' });
  }, /chapelcore\/link/);
});

test('release: a folder that already exists is refused', (t) => {
  const input = inputs(t);
  mkdirSync(input.out);
  assert.throws(() => {
    assembleRelease({ ...input, target: 'test' });
  }, /exists/);
});

test('release: folders are 755 and files 644, except what git marks executable', (t) => {
  const input = inputs(t);
  // the inputs come with whatever modes the tools left: a private file, a world-writable folder
  chmodSync(join(input.stageDir, 'apps/api/laravel/app/Thing.php'), 0o600);
  chmodSync(join(input.stageDir, 'apps/api/laravel/vendor/autoload.php'), 0o777);
  chmodSync(join(input.stageDir, 'apps/api/laravel/vendor'), 0o777);
  chmodSync(join(input.adminDir, 'index.html'), 0o755);
  assembleRelease({ ...input, target: 'test' });
  for (const path of tree(input.out)) {
    const expected = path.endsWith('/') || path === 'apps/api/laravel/artisan' ? '755' : '644';
    assert.equal(mode(join(input.out, path)), expected, path);
  }
});

// ── The archive ─────────────────────────────────────────────────────────────

/** `tar -tvzf`'s listing: one line per entry, permissions and owner first, name last. */
const listing = (archive) =>
  execFileSync('tar', ['-tvzf', archive], { encoding: 'utf8' }).trimEnd().split('\n');

test('archive: sorted, owned by root, 755/644, no links, names relative to the release', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'test' });
  const archive = join(scratch(t), `${ID}.tar.gz`);
  createArchive({ releaseDir: input.out, archivePath: archive });

  const lines = listing(archive);
  const names = lines.map((line) => line.replace(/^\S+ \S+ +\d+ \S+ \S+ /, ''));
  // tar lists a folder, then its contents; each folder's own entries come in sorted order
  const children = new Map();
  for (const name of names.slice(1)) {
    const clean = name.replace(/\/$/, '');
    const parent = clean.slice(0, clean.lastIndexOf('/'));
    children.set(parent, [...(children.get(parent) ?? []), clean]);
  }
  for (const [parent, found] of children) {
    assert.deepEqual(found, [...found].sort(), parent);
  }
  assert.equal(names[0], './');
  for (const line of lines) {
    assert.match(line, /^[d-]rwxr-xr-x |^-rw-r--r-- /, line);
    assert.match(line, / 0\/0 /, line);
    assert.doesNotMatch(line, /^[lh]| -> /, line);
  }
  assert.match(
    lines.find((line) => line.endsWith(' ./apps/api/laravel/artisan')),
    /^-rwxr-xr-x /,
  );
  assert.match(
    lines.find((line) => line.endsWith(' ./apps/api/laravel/app/Thing.php')),
    /^-rw-r--r-- /,
  );
});

test('archive: unpacking gives back the release folder exactly', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'test' });
  const archive = join(scratch(t), `${ID}.tar.gz`);
  createArchive({ releaseDir: input.out, archivePath: archive });
  const unpacked = scratch(t);
  execFileSync('tar', ['-xzf', archive, '-C', unpacked]);
  assert.deepEqual(tree(unpacked), tree(input.out));
});

test('archive: a failed pack leaves no partial file behind', (t) => {
  const folder = scratch(t);
  const archive = join(folder, `${ID}.tar.gz`);
  assert.throws(() => {
    createArchive({ releaseDir: join(folder, 'does-not-exist'), archivePath: archive });
  });
  assert.deepEqual(readdirSync(folder), []);
});

test('archive: an archive that already exists is refused', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'test' });
  const archive = join(scratch(t), `${ID}.tar.gz`);
  writeFileSync(archive, 'old');
  assert.throws(() => {
    createArchive({ releaseDir: input.out, archivePath: archive });
  }, /exists/);
});

test('checksums: sha256sum -c accepts the file and rejects a changed archive', (t) => {
  const input = inputs(t);
  assembleRelease({ ...input, target: 'test' });
  const folder = scratch(t);
  const archive = join(folder, `${ID}.tar.gz`);
  createArchive({ releaseDir: input.out, archivePath: archive });
  const sums = join(folder, 'checksums.sha256');
  writeChecksums([archive], sums);

  const text = readFileSync(sums, 'utf8');
  assert.match(text, new RegExp(`^[0-9a-f]{64}  ${ID}\\.tar\\.gz\\n$`));
  execFileSync('sha256sum', ['-c', 'checksums.sha256'], { cwd: folder, stdio: 'pipe' });

  writeFileSync(archive, 'changed');
  assert.throws(() =>
    execFileSync('sha256sum', ['-c', 'checksums.sha256'], { cwd: folder, stdio: 'pipe' }),
  );
});
