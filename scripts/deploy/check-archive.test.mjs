// check-archive.test.mjs — unit tests for scripts/deploy/check-archive.mjs.
// Why: the archive check is the last gate before a build reaches the host (phase-1.md §6.7
// "Archive check", R14), so each thing it refuses is shown to be refused, and a good archive
// to pass.
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`). The archives
// here are made with build-release.mjs's own functions from fixture folders; CI's `contract`
// job runs the check on the real build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { assembleRelease, createArchive, writeChecksums } from './build-release.mjs';
import {
  archiveProblems,
  checkArchive,
  parseListing,
  runArtisanVersion,
} from './check-archive.mjs';

const ID = '20261210T181500Z-a32ece2f1c3b';

/** A vendor/autoload.php that finds the core's classes, the way Composer's does. */
const AUTOLOAD = String.raw`<?php
spl_autoload_register(function (string $class): void {
  $prefix = 'ChapelCore\\Core\\';
  if (str_starts_with($class, $prefix)) {
    $file = __DIR__ . '/chapelcore/core/src/' . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
    if (is_file($file)) { require $file; }
  }
});
`;
const HEALTH_SERVICE = String.raw`<?php
namespace ChapelCore\Core\Health;
final class HealthService {}
`;
const PRODUCTION_ONLY = '{"packages":[],"dev":false,"dev-package-names":[]}\n';

/** What the admin's build holds beside its pages: its icons and its fonts' licenses. */
const ADMIN_FILES = [
  'favicon.ico',
  'favicon.svg',
  'apple-touch-icon.png',
  'site.webmanifest',
  'licenses/fonts/atkinson-hyperlegible-next/OFL.txt',
  'licenses/fonts/cinzel/OFL.txt',
  'licenses/fonts/dm-sans/OFL.txt',
  'licenses/fonts/lora/OFL.txt',
];

/** The license text of each font, which the site's build holds beside its pages. */
const WEB_LICENSES = [
  'licenses/fonts/atkinson-hyperlegible-next/OFL.txt',
  'licenses/fonts/cinzel/OFL.txt',
  'licenses/fonts/dm-sans/OFL.txt',
  'licenses/fonts/lora/OFL.txt',
];

/** A release with the site: its folder, its RELEASE file, the design page and its fonts' licenses. */
const WEB = [
  ['d', '755', 'web'],
  ['-', '644', 'web/RELEASE'],
  ['-', '644', 'web/design/index.html'],
  ...WEB_LICENSES.map((path) => ['-', '644', `web/${path}`]),
];

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'chapelcore-check-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

function put(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

const hasPhp = spawnSync('php', ['--version']).status === 0;

/** A release folder built from fixtures, packed, with its checksums file; returns the paths. */
function build(
  t,
  { artisan = '<?php echo "Laravel Framework 0.0.0\\n";\n', extra = {}, without = [] } = {},
) {
  const root = scratch(t);
  put(root, {
    'stage/apps/api/laravel/artisan': artisan,
    'stage/apps/api/laravel/vendor/autoload.php': AUTOLOAD,
    'stage/apps/api/laravel/vendor/composer/installed.json': PRODUCTION_ONLY,
    'stage/apps/api/laravel/vendor/chapelcore/core/composer.json': '{}\n',
    'stage/apps/api/laravel/vendor/chapelcore/core/src/Health/HealthService.php': HEALTH_SERVICE,
    'admin-build/index.html': '<html/>\n',
    ...Object.fromEntries(ADMIN_FILES.map((path) => [`admin-build/${path}`, 'x\n'])),
    'version.json': '{"version":"0.1.0","codename":null}\n',
    ...Object.fromEntries(
      Object.entries(extra).map(([path, content]) => [`stage/${path}`, content]),
    ),
  });
  for (const path of without) {
    rmSync(join(root, 'stage', path), { recursive: true, force: true });
  }
  const out = join(root, 'release');
  assembleRelease({
    stageDir: join(root, 'stage'),
    adminDir: join(root, 'admin-build'),
    webDir: null,
    versionFile: join(root, 'version.json'),
    executables: new Set(['apps/api/laravel/artisan']),
    out,
    releaseId: ID,
    target: 'production',
  });
  const folder = join(root, 'dist');
  mkdirSync(folder);
  const archive = join(folder, `${ID}.tar.gz`);
  createArchive({ releaseDir: out, archivePath: archive });
  writeChecksums([archive], join(folder, 'checksums.sha256'));
  return { root, folder, archive, out };
}

// ── Reading tar's listing ───────────────────────────────────────────────────

test('listing: type, permissions, owner and path, with the leading ./ and the folder slash removed', () => {
  const output = [
    'drwxr-xr-x 0/0               0 2026-12-04 17:52 ./',
    'drwxr-xr-x 0/0               0 2026-12-04 17:52 ./apps/',
    '-rwxr-xr-x 0/0              12 2026-12-04 17:52 ./apps/api/laravel/artisan',
    '-rw-r--r-- 0/0               5 2026-12-04 17:52 ./a file with spaces.txt',
    'lrwxrwxrwx 0/0               0 2026-12-04 17:52 ./vendor/chapelcore/core -> ../../libs/core',
    'hrwxr-xr-x 0/0               0 2026-12-04 17:52 ./copy link to ./original',
  ].join('\n');
  assert.deepEqual(parseListing(output), [
    { type: 'd', permissions: '755', owner: '0/0', path: '', link: null },
    { type: 'd', permissions: '755', owner: '0/0', path: 'apps', link: null },
    { type: '-', permissions: '755', owner: '0/0', path: 'apps/api/laravel/artisan', link: null },
    { type: '-', permissions: '644', owner: '0/0', path: 'a file with spaces.txt', link: null },
    {
      type: 'l',
      permissions: '777',
      owner: '0/0',
      path: 'vendor/chapelcore/core',
      link: '../../libs/core',
    },
    { type: 'h', permissions: '755', owner: '0/0', path: 'copy link to ./original', link: null },
  ]);
});

test('listing: a line that is not a tar listing line is an error, not silently skipped', () => {
  assert.throws(() => parseListing('tar: something went wrong'), /tar: something went wrong/);
});

// ── What the check refuses ──────────────────────────────────────────────────

/** A listing of a good release, one entry per line: [type, permissions, path]. */
const GOOD = [
  ['d', '755', ''],
  ['-', '644', 'RELEASE'],
  ['-', '644', 'version.json'],
  ['d', '755', 'admin'],
  ['-', '644', 'admin/RELEASE'],
  ['-', '644', 'admin/.htaccess'],
  ...ADMIN_FILES.map((path) => ['-', '644', `admin/${path}`]),
  ['d', '755', 'apps/api/laravel'],
  ['-', '755', 'apps/api/laravel/artisan'],
  ['-', '644', 'apps/api/laravel/vendor/autoload.php'],
  ['-', '644', 'apps/api/laravel/vendor/chapelcore/core/composer.json'],
  ['-', '644', 'apps/api/laravel/vendor/chapelcore/core/src/Health/HealthService.php'],
].map(([type, permissions, path]) => ({ type, permissions, owner: '0/0', path, link: null }));

const without = (...paths) => GOOD.filter((entry) => !paths.includes(entry.path));
const plus = (...entries) => [
  ...GOOD,
  ...entries.map(([type, permissions, path, link = null]) => ({
    type,
    permissions,
    owner: '0/0',
    path,
    link,
  })),
];

test('listing: only a literal ./ is removed, so a name starting with a dot keeps it', () => {
  const output = [
    'drwxr-xr-x 0/0 0 2026-12-04 17:52 ./',
    '-rw-r--r-- 0/0 5 2026-12-04 17:52 .env',
    'drwxr-xr-x 0/0 0 2026-12-04 17:52 .git/',
    '-rw-r--r-- 0/0 5 2026-12-04 17:52 ./.htaccess',
  ].join('\n');
  assert.deepEqual(
    parseListing(output).map((entry) => entry.path),
    ['', '.env', '.git', '.htaccess'],
  );
});

test('check: a good archive has no problems', () => {
  assert.deepEqual(archiveProblems(GOOD), []);
});

test("check: each of the admin's icons and font licenses must be there", () => {
  for (const file of ADMIN_FILES) {
    const problems = archiveProblems(without(`admin/${file}`));
    assert.equal(problems.length, 1, file);
    assert.match(problems[0], new RegExp(`admin/${file.replaceAll('.', '\\.')}`));
  }
});

test('check: a symlink or a hard link is refused', () => {
  const soft = archiveProblems(
    plus(['l', '777', 'apps/api/laravel/vendor/chapelcore/core', '../x']),
  );
  assert.match(soft.join('\n'), /symbolic link.*vendor\/chapelcore\/core/);
  const hard = archiveProblems(plus(['h', '644', 'apps/api/laravel/vendor/copy']));
  assert.match(hard.join('\n'), /link.*vendor\/copy/);
});

test('check: devices, pipes and other special files are refused', () => {
  assert.match(archiveProblems(plus(['c', '644', 'dev'])).join('\n'), /dev/);
  assert.match(archiveProblems(plus(['p', '644', 'pipe'])).join('\n'), /pipe/);
});

test('check: secrets, tests, storage and tool files are refused', () => {
  for (const path of [
    'apps/api/laravel/.env',
    'apps/api/laravel/.env.example',
    'apps/api/laravel/tests/Feature/HealthTest.php',
    'apps/api/laravel/storage/logs/laravel.log',
    'apps/api/laravel/phpunit.xml',
    'apps/api/laravel/vendor/phpunit/phpunit/src/Framework/TestCase.php',
    'apps/api/laravel/vendor/chapelcore/core/PHPUnit.xml.dist',
    'node_modules/left-pad/index.js',
    'admin/node_modules/x.js',
    '.git/config',
    'dist/index.html',
  ]) {
    const found = archiveProblems(plus(['-', '644', path]));
    assert.equal(found.length, 1, path);
    assert.ok(found[0].includes(path), found[0]);
  }
});

test('check: paths outside the release are refused', () => {
  for (const path of ['/etc/passwd', '../sibling/file.txt', 'admin/../../x']) {
    assert.equal(archiveProblems(plus(['-', '644', path])).length, 1, path);
  }
});

test('check: paths the server turns into links are refused, with or without content', () => {
  for (const path of [
    'api',
    'api/artisan',
    'web/admin',
    'web/admin/index.html',
    'web/.well-known',
    'web/.well-known/chapelcore-check.txt',
    'apps/api/laravel/public/.well-known',
    'apps/api/laravel/public/.well-known/security.txt',
  ]) {
    const found = archiveProblems(plus(...WEB, ['-', '644', path]));
    assert.equal(found.length, 1, path);
    assert.match(found[0], /link/, path);
  }
});

test('check: a cached Laravel config, route or events file is refused', () => {
  for (const name of ['config', 'events', 'routes-v7', 'routes']) {
    const path = `apps/api/laravel/bootstrap/cache/${name}.php`;
    assert.equal(archiveProblems(plus(['-', '644', path])).length, 1, path);
  }
  for (const name of ['packages', 'services']) {
    assert.deepEqual(
      archiveProblems(plus(['-', '644', `apps/api/laravel/bootstrap/cache/${name}.php`])),
      [],
      name,
    );
  }
});

test('check: a core with no files under src/ is refused', () => {
  const found = archiveProblems(
    without('apps/api/laravel/vendor/chapelcore/core/src/Health/HealthService.php'),
  );
  assert.equal(found.length, 1);
  assert.match(found[0], /vendor\/chapelcore\/core\/src/);
});

test('check: a folder named like a forbidden file is refused too', () => {
  assert.equal(archiveProblems(plus(['d', '755', 'apps/api/laravel/tests'])).length, 1);
  assert.equal(archiveProblems(plus(['d', '755', 'apps/api/laravel/storage'])).length, 1);
});

test('check: names that only contain a forbidden word are not refused', () => {
  const found = archiveProblems(
    plus(
      ['-', '644', 'apps/api/laravel/app/Http/Controllers/TestsController.php'],
      [
        '-',
        '644',
        'apps/api/laravel/vendor/laravel/framework/src/Illuminate/Foundation/Testing/TestCase.php',
      ],
      ['-', '644', 'apps/api/laravel/vendor/laravel/framework/.envelope'],
      ['-', '644', 'admin/_nuxt/storage.js'],
      ['-', '644', 'apps/api/laravel/public/index.php'],
    ),
  );
  assert.deepEqual(found, []);
});

test('check: modes other than 755 folders, 644 files and the executable artisan are refused', () => {
  assert.equal(archiveProblems(plus(['-', '600', 'admin/a.js'])).length, 1);
  assert.equal(archiveProblems(plus(['-', '755', 'admin/b.js'])).length, 1);
  assert.equal(archiveProblems(plus(['-', '666', 'admin/c.js'])).length, 1);
  assert.equal(archiveProblems(plus(['d', '700', 'admin/d'])).length, 1);
  assert.equal(archiveProblems(plus(['d', '775', 'admin/e'])).length, 1);
  assert.equal(
    archiveProblems(
      GOOD.map((e) => (e.path === 'apps/api/laravel/artisan' ? { ...e, permissions: '644' } : e)),
    ).length,
    1,
  );
});

test('check: files not owned by root:root are refused', () => {
  const found = archiveProblems(
    GOOD.map((e) => (e.path === 'version.json' ? { ...e, owner: '1000/1000' } : e)),
  );
  assert.equal(found.length, 1);
  assert.match(found[0], /version\.json.*1000\/1000/);
});

test('check: a release missing a file the server needs is refused, each named', () => {
  for (const path of [
    'RELEASE',
    'version.json',
    'admin/RELEASE',
    'admin/.htaccess',
    'apps/api/laravel/artisan',
    'apps/api/laravel/vendor/autoload.php',
    'apps/api/laravel/vendor/chapelcore/core/composer.json',
  ]) {
    const found = archiveProblems(without(path));
    assert.equal(found.length, 1, path);
    assert.ok(found[0].includes(path), found[0]);
  }
});

test('check: web/ without its RELEASE is refused', () => {
  const rest = WEB.filter(([, , path]) => path !== 'web/RELEASE');
  const found = archiveProblems(plus(...rest, ['-', '644', 'web/index.html']));
  assert.equal(found.length, 1);
  assert.match(found[0], /web\/RELEASE/);
  assert.deepEqual(archiveProblems(plus(...WEB)), []);
});

test("check: a release with the site must hold each of its fonts' licenses", () => {
  for (const license of WEB_LICENSES) {
    const rest = WEB.filter(([, , path]) => path !== `web/${license}`);
    assert.deepEqual(archiveProblems(plus(...rest)), [`missing file: web/${license}`], license);
  }
});

test('check: a release with the site must hold the design page', () => {
  const rest = WEB.filter(([, , path]) => path !== 'web/design/index.html');
  assert.deepEqual(archiveProblems(plus(...rest)), ['missing file: web/design/index.html']);
});

// ── The whole check on real archives ────────────────────────────────────────

test('archive: one built from fixtures passes (without running artisan)', (t) => {
  const { archive } = build(t);
  assert.deepEqual(checkArchive(archive, { artisan: false }), []);
});

test('archive: the id in the file name must be the id in RELEASE', (t) => {
  const { archive, folder } = build(t);
  const other = join(folder, '20261210T181500Z-000000000000.tar.gz');
  execFileSync('cp', [archive, other]);
  writeChecksums([other], join(folder, 'checksums.sha256'));
  assert.match(
    checkArchive(other, { artisan: false }).join('\n'),
    /RELEASE.*20261210T181500Z-a32ece2f1c3b.*20261210T181500Z-000000000000/s,
  );
});

test('archive: a file name that is not a release id is refused', (t) => {
  const { archive, folder } = build(t);
  const bad = join(folder, 'release.tar.gz');
  execFileSync('cp', [archive, bad]);
  assert.match(checkArchive(bad, { artisan: false }).join('\n'), /release\.tar\.gz/);
});

test('archive: a changed archive fails its checksum, and a missing checksums file is a problem', (t) => {
  const { archive, folder } = build(t);
  const sums = join(folder, 'checksums.sha256');
  execFileSync('cp', [sums, `${sums}.good`]);
  writeFileSync(archive, 'changed');
  assert.match(checkArchive(archive, { artisan: false }).join('\n'), /checksum/i);
  rmSync(sums);
  assert.match(checkArchive(archive, { artisan: false }).join('\n'), /checksums\.sha256/);
});

test('archive: problems are listed together, not one at a time', (t) => {
  // a symlink and a secret inside the packed release, put there by tar directly because
  // assembleRelease refuses both; no --numeric-owner here, so the owners are written as names
  const { archive, out, folder } = build(t);
  symlinkSync('artisan', join(out, 'apps/api/laravel/alias'));
  put(out, { 'apps/api/laravel/.env': 'SECRET=1\n' });
  rmSync(archive);
  execFileSync('tar', [
    '-czf',
    archive,
    '--sort=name',
    '--owner=0',
    '--group=0',
    '--mode=u=rwX,go=rX',
    '-C',
    out,
    '.',
  ]);
  writeChecksums([archive], join(folder, 'checksums.sha256'));
  const found = checkArchive(archive, { artisan: false });
  assert.equal(found.length, 2, found.join('\n'));
  assert.match(found.join('\n'), /symbolic link: apps\/api\/laravel\/alias/);
  assert.match(found.join('\n'), /apps\/api\/laravel\/\.env must not be in a release/);
});

test('archive: names without the ./ prefix are read as they are, so .env and .git are still refused', (t) => {
  const { folder, out } = build(t);
  put(out, { '.env': 'SECRET=1\n', '.git/config': 'x\n' });
  const archive = join(folder, `${ID}.tar.gz`);
  rmSync(archive);
  execFileSync('tar', [
    '-czf',
    archive,
    '--owner=0',
    '--group=0',
    '--mode=u=rwX,go=rX',
    '-C',
    out,
    ...readdirSync(out),
  ]);
  writeChecksums([archive], join(folder, 'checksums.sha256'));
  const found = checkArchive(archive, { artisan: false }).join('\n');
  assert.match(found, /\.env must not be in a release/);
  assert.match(found, /\.git\/config must not be in a release/);
});

test('archive: a release installed with dev packages is refused', { skip: !hasPhp }, (t) => {
  const { archive } = build(t, {
    extra: {
      'apps/api/laravel/vendor/composer/installed.json':
        '{"packages":[],"dev":true,"dev-package-names":["phpunit/phpunit"]}\n',
    },
  });
  assert.match(checkArchive(archive, { artisan: false }).join('\n'), /dev packages/);
});

test('archive: a release without vendor/composer/installed.json is refused', (t) => {
  const { archive } = build(t, { without: ['apps/api/laravel/vendor/composer/installed.json'] });
  assert.match(checkArchive(archive, { artisan: false }).join('\n'), /installed\.json is missing/);
});

test(
  'archive: a core that the autoloader cannot load is refused, though artisan --version runs',
  { skip: !hasPhp },
  (t) => {
    const { archive } = build(t, {
      without: ['apps/api/laravel/vendor/chapelcore/core/src/Health/HealthService.php'],
      extra: { 'apps/api/laravel/vendor/chapelcore/core/src/Other.php': '<?php\n' },
    });
    const found = checkArchive(archive);
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], /core does not load/);
  },
);

// ── Running artisan from the unpacked archive ───────────────────────────────

test(
  'artisan: the check unpacks the archive and runs `artisan --version` from it',
  { skip: !hasPhp },
  (t) => {
    const { archive } = build(t);
    assert.deepEqual(checkArchive(archive), []);
  },
);

test(
  "artisan: a release whose artisan fails is a problem, with artisan's own message",
  { skip: !hasPhp },
  (t) => {
    const { archive } = build(t, {
      artisan: '<?php fwrite(STDERR, "Class missing\\n"); exit(1);\n',
    });
    const found = checkArchive(archive);
    assert.equal(found.length, 1);
    assert.match(found[0], /artisan --version.*Class missing/s);
  },
);

test(
  'artisan: it runs with its own storage folder, so the unpacked release needs no server links',
  { skip: !hasPhp },
  (t) => {
    const dir = scratch(t);
    put(dir, { 'apps/api/laravel/artisan': '<?php echo getenv("LARAVEL_STORAGE_PATH"), "\\n";\n' });
    const result = runArtisanVersion(dir);
    assert.equal(result.ok, true);
    assert.match(result.output, /^\/.+/);
    assert.notEqual(result.output.trim(), '');
  },
);
