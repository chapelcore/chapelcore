// server.test.mjs — tests for scripts/deploy/server.sh and scripts/deploy/rollback.sh.
// Why: these two scripts change what the live site serves, so every step they take, and every
// bad input or failure they must survive, is shown against a scratch home folder
// (phase-1.md §6.7 "server.sh" and "Rollback", §7 "Deploy scripts").
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`). The scripts run
// under the real `sh` with HOME pointing at a temporary folder laid out like ~/chapelcore/,
// and a stub `php` first on PATH that records where and with what it was called.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const SERVER = fileURLToPath(new URL('./server.sh', import.meta.url));
const ROLLBACK = fileURLToPath(new URL('./rollback.sh', import.meta.url));

/** Release ids on different days; `commit` tells two ids on one day apart. */
function releaseId(day, commit = 'a32ece2f1c3b') {
  return `202612${String(day).padStart(2, '0')}T181500Z-${commit}`;
}
const ID = releaseId(10);

/**
 * A stand-in for `php`: it records its folder, its arguments, what it sees through the
 * `.env` and `storage` links, and fails the command named in STUB_FAIL.
 */
const STUB_PHP = `#!/bin/sh
env_line=$(head -n 1 apps/api/laravel/.env 2> /dev/null || echo none)
logs=no
if [ -d apps/api/laravel/storage/logs ]; then logs=yes; fi
printf '%s | %s | env=%s | logs=%s\\n' "$PWD" "$*" "$env_line" "$logs" >> "$STUB_LOG"
echo 'php says hello on stdout'
case "$*" in
  *chapelcore:doctor*) if [ "\${STUB_FAIL:-}" = doctor ]; then echo 'doctor: database is down' >&2; exit 1; fi ;;
  *migrate*) if [ "\${STUB_FAIL:-}" = migrate ]; then echo 'migrate: table exists' >&2; exit 1; fi ;;
esac
exit 0
`;

function put(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

/** A home folder with `~/chapelcore/<env>/` as it is before a first deploy, and the stub php. */
function world(t, env = 'test') {
  const home = mkdtempSync(join(tmpdir(), 'chapelcore-server-'));
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
  });
  const base = join(home, 'chapelcore', env);
  put(base, {
    'releases/placeholder/index.html': 'placeholder\n',
    'shared/.env': 'APP_KEY=from-shared\nAPP_ENV=production\n',
  });
  mkdirSync(join(base, 'incoming'));
  symlinkSync('releases/placeholder', join(base, 'current'));
  const bin = join(home, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'php'), STUB_PHP, { mode: 0o755 });
  // A mv that records its arguments, then does the real thing.
  const realMv = execFileSync('which', ['mv'], { encoding: 'utf8' }).trim();
  writeFileSync(
    join(bin, 'mv'),
    `#!/bin/sh\nprintf '%s\\n' "$*" >> "$STUB_LOG.mv"\nexec ${realMv} "$@"\n`,
    { mode: 0o755 },
  );
  return { home, base, bin, log: join(home, 'php.log'), env };
}

/** Upload an archive the way the workflow does: incoming/<id>/<id>.tar.gz. */
function upload(w, id, { web = false, files = {} } = {}) {
  const source = mkdtempSync(join(w.home, 'source-'));
  put(source, {
    RELEASE: `${id}\n`,
    'version.json': '{"version":"0.1.0","codename":null}\n',
    'apps/api/laravel/artisan': '#!/usr/bin/env php\n',
    'apps/api/laravel/public/index.php': '<?php\n',
    'admin/index.html': '<html></html>\n',
    ...(web ? { 'web/index.html': '<html></html>\n' } : {}),
    ...files,
  });
  execFileSync('chmod', ['755', join(source, 'apps/api/laravel/artisan')]);
  const dir = join(w.base, 'incoming', id);
  mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-czf', join(dir, `${id}.tar.gz`), '-C', source, '.']);
  return dir;
}

/** Run server.sh with HOME set to the scratch folder. */
function server(w, args, extraEnv = {}) {
  return spawnSync('sh', [SERVER, ...args], {
    encoding: 'utf8',
    env: {
      PATH: `${w.bin}:${process.env.PATH}`,
      HOME: w.home,
      STUB_LOG: w.log,
      ...extraEnv,
    },
  });
}

function rollback(w, args, options = {}) {
  return spawnSync('sh', [ROLLBACK, ...args], {
    encoding: 'utf8',
    env: { PATH: `${w.bin}:${process.env.PATH}`, HOME: w.home, STUB_LOG: w.log },
    ...options,
  });
}

/** Succeeds, or fails the test with the script's own output. */
function ok(result) {
  assert.equal(result.status, 0, `exit ${result.status}\n${result.stdout}\n${result.stderr}`);
  return result;
}

function names(dir) {
  return readdirSync(dir).sort();
}

function phpCalls(w) {
  return existsSync(w.log) ? readFileSync(w.log, 'utf8').trim().split('\n') : [];
}

/** A release folder as an earlier deploy left it, with a link into shared/ like a real one. */
function seed(w, id, { prepared = true } = {}) {
  const dir = join(w.base, 'releases', id);
  mkdirSync(dir);
  writeFileSync(join(dir, 'RELEASE'), `${id}\n`);
  symlinkSync('../../shared', join(dir, 'shared-link'));
  if (prepared) {
    writeFileSync(join(dir, '.prepared'), '');
  }
  return dir;
}

/** A lock as a run left it; the default pid is one that isn't running. */
function lockHeldBy(w, id, { run = 'manual-1', pid = '999999999' } = {}) {
  mkdirSync(join(w.base, '.deploy.lock'));
  writeFileSync(
    join(w.base, '.deploy.lock/holder'),
    `${id} run=${run} pid=${pid} started=2026-12-10T18:00:00Z\n`,
  );
}

// ── What it refuses to start with ───────────────────────────────────────────

test('arguments: no arguments, a missing id, an extra one, or an unknown command is a usage error', (t) => {
  const w = world(t);
  for (const args of [
    [],
    ['prepare'],
    ['prepare', 'test'],
    ['prepare', 'test', ID, 'extra'],
    ['deploy', 'test', ID],
  ]) {
    const result = server(w, args);
    assert.equal(result.status, 2, args.join(' '));
    assert.match(result.stderr, /usage|unknown command/);
  }
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
});

test('environment: only test and prod, so no other folder can be reached', (t) => {
  const w = world(t);
  for (const env of ['production', 'Test', '', '../test', 'test/..', '.']) {
    for (const command of ['prepare', 'switch', 'finish']) {
      const result = server(w, [command, env, ID]);
      assert.equal(result.status, 2, `${command} '${env}'`);
      assert.match(result.stderr, /test or prod/);
    }
  }
  assert.deepEqual(names(join(w.home, 'chapelcore')), ['test']);
});

test('release id: anything off the pattern is refused by every command, before anything is touched', (t) => {
  const w = world(t);
  upload(w, ID);
  const bad = [
    '',
    '..',
    '../x',
    `${ID}/..`,
    `${ID}/x`,
    '../../shared',
    'placeholder',
    '-rf',
    ID.toUpperCase(),
    ID.slice(0, -1),
    `${ID}0`,
    `${ID} x`,
    `${ID}\n`,
    '20261210T181500-a32ece2f1c3b',
    '2026121T1815000Z-a32ece2f1c3b',
  ];
  for (const id of bad) {
    for (const command of ['prepare', 'switch', 'finish']) {
      const result = server(w, [command, 'test', id]);
      assert.equal(result.status, 2, `${command} ${JSON.stringify(id)}`);
      assert.match(result.stderr, /not a release id/);
    }
  }
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
  assert.equal(existsSync(join(w.base, 'incoming', ID)), true, 'the upload is left alone');
});

test('home: without HOME nothing runs', () => {
  const result = spawnSync('sh', [SERVER, 'finish', 'test', ID], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /HOME is not set/);
});

// ── prepare ─────────────────────────────────────────────────────────────────

test('prepare: unpacks the release, makes the links and the storage tree, and runs the doctor then migrate from the new release', (t) => {
  const w = world(t);
  upload(w, ID);
  const result = ok(server(w, ['prepare', 'test', ID], { GITHUB_RUN_ID: '42' }));
  assert.match(result.stderr, /ready; current is untouched/);

  const release = join(w.base, 'releases', ID);
  assert.deepEqual(names(join(w.base, 'releases')), [ID, 'placeholder']);
  assert.equal(readFileSync(join(release, 'RELEASE'), 'utf8'), `${ID}\n`);

  const links = {
    'apps/api/laravel/.env': '../../../../../shared/.env',
    'apps/api/laravel/storage': '../../../../../shared/storage',
    'apps/api/laravel/public/.well-known': '../../../../../../shared/.well-known',
    api: 'apps/api/laravel',
  };
  for (const [path, linkTarget] of Object.entries(links)) {
    assert.equal(readlinkSync(join(release, path)), linkTarget, path);
  }
  assert.equal(
    readFileSync(join(release, 'apps/api/laravel/.env'), 'utf8'),
    'APP_KEY=from-shared\nAPP_ENV=production\n',
    'the .env link reaches shared/.env',
  );
  assert.equal(existsSync(join(release, 'api/artisan')), true, 'the api link reaches artisan');
  assert.notEqual(
    statSync(join(release, 'api/artisan')).mode & 0o111,
    0,
    'artisan stays executable',
  );
  assert.equal(existsSync(join(release, 'web')), false, 'no web folder when the archive has none');

  for (const dir of [
    'app/private',
    'app/public',
    'framework/cache/data',
    'framework/sessions',
    'framework/views',
    'logs',
  ]) {
    assert.equal(statSync(join(w.base, 'shared/storage', dir)).isDirectory(), true, dir);
  }
  assert.equal(statSync(join(w.base, 'shared/.well-known')).isDirectory(), true);

  const calls = phpCalls(w);
  assert.equal(calls.length, 2);
  assert.equal(
    calls[0],
    `${release} | api/artisan chapelcore:doctor | env=APP_KEY=from-shared | logs=yes`,
  );
  assert.equal(
    calls[1],
    `${release} | api/artisan migrate --force | env=APP_KEY=from-shared | logs=yes`,
  );

  assert.equal(
    readlinkSync(join(w.base, 'current')),
    'releases/placeholder',
    'current is untouched',
  );
  assert.match(
    readFileSync(join(w.base, '.deploy.lock/holder'), 'utf8'),
    new RegExp(`^${ID} run=42-1 pid=[0-9]+ started=`),
  );
  assert.equal(existsSync(join(w.base, 'releases', `${ID}.partial`)), false);
  assert.equal(
    existsSync(join(w.base, 'incoming', ID, `${ID}.tar.gz`)),
    true,
    'the upload stays until finish',
  );
});

test('prepare: a release with a web folder (test) gets the admin and .well-known links in it', (t) => {
  const w = world(t);
  upload(w, ID, { web: true });
  ok(server(w, ['prepare', 'test', ID]));
  const web = join(w.base, 'releases', ID, 'web');
  assert.equal(readlinkSync(join(web, 'admin')), '../admin');
  assert.equal(readlinkSync(join(web, '.well-known')), '../../../shared/.well-known');
  assert.equal(existsSync(join(web, 'admin/index.html')), true, 'web/admin reaches the admin');
  execFileSync('test', ['-d', join(web, '.well-known')]);
});

test('prepare: leaves what is already in shared/ as it was', (t) => {
  const w = world(t);
  put(w.base, {
    'shared/storage/logs/chapelcore.log': 'an earlier line\n',
    'shared/storage/app/private/upload.bin': 'kept\n',
    'shared/.well-known/chapelcore-check.txt': 'ok\n',
  });
  execFileSync('chmod', ['600', join(w.base, 'shared/.env')]);
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID]));
  assert.equal(
    readFileSync(join(w.base, 'shared/storage/logs/chapelcore.log'), 'utf8'),
    'an earlier line\n',
  );
  assert.equal(
    readFileSync(join(w.base, 'shared/storage/app/private/upload.bin'), 'utf8'),
    'kept\n',
  );
  assert.equal(
    readFileSync(join(w.base, 'shared/.well-known/chapelcore-check.txt'), 'utf8'),
    'ok\n',
  );
  assert.equal(statSync(join(w.base, 'shared/.env')).mode & 0o777, 0o600);
});

test('prepare: a doctor failure removes the release, never runs migrate, and leaves current and shared/ alone', (t) => {
  const w = world(t);
  upload(w, ID);
  const result = server(w, ['prepare', 'test', ID], { STUB_FAIL: 'doctor' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /doctor reported a problem/);
  assert.match(result.stderr, new RegExp(`releases/${ID} removed, current untouched`));
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
  assert.deepEqual(
    phpCalls(w).map((line) => line.split(' | ')[1]),
    ['api/artisan chapelcore:doctor'],
  );
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
  assert.equal(
    readFileSync(join(w.base, 'shared/.env'), 'utf8'),
    'APP_KEY=from-shared\nAPP_ENV=production\n',
  );
  assert.equal(
    statSync(join(w.base, 'shared/storage/logs')).isDirectory(),
    true,
    'removing the release did not follow its links',
  );
});

test('prepare: a migration failure removes the release and leaves current alone', (t) => {
  const w = world(t);
  upload(w, ID);
  const result = server(w, ['prepare', 'test', ID], { STUB_FAIL: 'migrate' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /migration failed/);
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
  assert.equal(phpCalls(w).length, 2, 'the doctor ran first, then migrate');
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
  assert.equal(statSync(join(w.base, 'shared/storage/logs')).isDirectory(), true);
});

test('prepare: doctor and migrate run in that order, each from the new release, not from current', (t) => {
  const w = world(t);
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID]));
  const folders = phpCalls(w).map((line) => line.split(' | ')[0]);
  assert.deepEqual(folders, [join(w.base, 'releases', ID), join(w.base, 'releases', ID)]);
});

test('prepare: a missing archive, or a missing shared/.env, stops before anything is unpacked', (t) => {
  const w = world(t);
  assert.equal(server(w, ['prepare', 'test', ID]).status, 1, 'no upload at all');
  upload(w, ID);
  rmSync(join(w.base, 'shared/.env'));
  const result = server(w, ['prepare', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /shared\/\.env is missing/);
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
  assert.equal(
    existsSync(join(w.base, '.deploy.lock')),
    false,
    'no lock taken for a refusal that needs none',
  );
  assert.equal(phpCalls(w).length, 0);
});

test('prepare: an archive that is not an archive leaves no half release', (t) => {
  const w = world(t);
  const dir = join(w.base, 'incoming', ID);
  mkdirSync(dir);
  writeFileSync(join(dir, `${ID}.tar.gz`), 'this is not gzip\n');
  const result = server(w, ['prepare', 'test', ID]);
  assert.equal(result.status, 1);
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
});

test('prepare: an archive that holds a path the server links is refused, not linked into', (t) => {
  const w = world(t);
  upload(w, ID, { files: { 'apps/api/laravel/storage/logs/oops.log': 'x\n' } });
  const result = server(w, ['prepare', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /the server makes that link/);
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
});

test('prepare: a release that already exists is left alone', (t) => {
  const w = world(t);
  const existing = seed(w, ID);
  upload(w, ID);
  const result = server(w, ['prepare', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /already exists/);
  assert.equal(readFileSync(join(existing, 'RELEASE'), 'utf8'), `${ID}\n`);
  assert.equal(existsSync(join(existing, 'shared-link')), true);
  assert.equal(phpCalls(w).length, 0);
});

test('prepare: a .partial folder left by a dead run of the same id is replaced', (t) => {
  const w = world(t);
  put(w.base, { [`releases/${ID}.partial/old-junk.txt`]: 'x\n' });
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID]));
  assert.deepEqual(names(join(w.base, 'releases')), [ID, 'placeholder']);
  assert.equal(existsSync(join(w.base, 'releases', ID, 'old-junk.txt')), false);
});

test('lock: a second prepare while one is held fails and names the holder, and leaves its release alone', (t) => {
  const w = world(t);
  const first = releaseId(10);
  const second = releaseId(11);
  upload(w, first);
  upload(w, second);
  ok(server(w, ['prepare', 'test', first], { GITHUB_RUN_ID: '7001' }));

  const result = server(w, ['prepare', 'test', second], { GITHUB_RUN_ID: '7002' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, new RegExp(`another deploy holds the lock: ${first} run=7001`));
  assert.doesNotMatch(result.stderr, /older than 30 minutes/);
  assert.deepEqual(names(join(w.base, 'releases')), [first, 'placeholder']);
  assert.match(readFileSync(join(w.base, '.deploy.lock/holder'), 'utf8'), new RegExp(`^${first} `));
});

test('lock: one older than 30 minutes is reported, and still not broken', (t) => {
  const w = world(t);
  const first = releaseId(10);
  const second = releaseId(11);
  upload(w, first);
  upload(w, second);
  ok(server(w, ['prepare', 'test', first]));
  const old = new Date(Date.now() - 40 * 60 * 1000);
  utimesSync(join(w.base, '.deploy.lock'), old, old);

  const result = server(w, ['prepare', 'test', second]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /older than 30 minutes/);
  assert.equal(existsSync(join(w.base, '.deploy.lock/holder')), true);
  assert.deepEqual(names(join(w.base, 'releases')), [first, 'placeholder']);
});

// ── switch ──────────────────────────────────────────────────────────────────

test('switch: prints only the old target on stdout, then points current at the release', (t) => {
  const w = world(t);
  seed(w, ID);
  const result = ok(server(w, ['switch', 'test', ID]));
  assert.equal(result.stdout, 'releases/placeholder\n');
  assert.equal(readlinkSync(join(w.base, 'current')), `releases/${ID}`);
  assert.equal(existsSync(join(w.base, 'current.next')), false);
  assert.equal(lstatSync(join(w.base, 'current')).isSymbolicLink(), true);
  assert.equal(readFileSync(join(w.base, 'current/RELEASE'), 'utf8'), `${ID}\n`);
});

test('switch: a second switch prints the release the first one made current', (t) => {
  const w = world(t);
  const first = releaseId(10);
  const second = releaseId(11);
  seed(w, first);
  seed(w, second);
  ok(server(w, ['switch', 'test', first]));
  const result = ok(server(w, ['switch', 'test', second]));
  assert.equal(result.stdout, `releases/${first}\n`);
  assert.equal(readlinkSync(join(w.base, 'current')), `releases/${second}`);
});

test('switch: a stale current.next from a dead run does not get in the way', (t) => {
  const w = world(t);
  seed(w, ID);
  symlinkSync('releases/placeholder', join(w.base, 'current.next'));
  ok(server(w, ['switch', 'test', ID]));
  assert.equal(readlinkSync(join(w.base, 'current')), `releases/${ID}`);
  assert.equal(existsSync(join(w.base, 'current.next')), false);
});

test('switch: a release that is not there, or is a file or a link, is refused and current stays', (t) => {
  const w = world(t);
  assert.equal(server(w, ['switch', 'test', ID]).status, 1, 'no such release');
  writeFileSync(join(w.base, 'releases', ID), 'a file\n');
  assert.equal(server(w, ['switch', 'test', ID]).status, 1, 'a file');
  rmSync(join(w.base, 'releases', ID));
  symlinkSync('placeholder', join(w.base, 'releases', ID));
  assert.equal(server(w, ['switch', 'test', ID]).status, 1, 'a link');
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
});

test('switch: with no current link there is nothing to roll back to, so it refuses', (t) => {
  const w = world(t);
  seed(w, ID);
  rmSync(join(w.base, 'current'));
  const result = server(w, ['switch', 'test', ID]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(existsSync(join(w.base, 'current')), false);
});

// ── finish ──────────────────────────────────────────────────────────────────

test('finish: keeps the newest 5 releases, ignores placeholder and spike folders, and frees the lock', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6, 7, 8].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  mkdirSync(join(w.base, 'releases/spike-1'));
  mkdirSync(join(w.base, 'releases/notes'));
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[7]}`, join(w.base, 'current'));
  upload(w, ID);
  lockHeldBy(w, ID);
  put(w.base, { [`releases/${releaseId(9)}.partial/x`]: 'x\n' });

  const result = ok(server(w, ['finish', 'test', ID]));
  assert.deepEqual(
    names(join(w.base, 'releases')),
    ['notes', 'placeholder', 'spike-1', ...ids.slice(3)].sort(),
  );
  assert.match(result.stderr, new RegExp(`removed releases/${ids[0]}`));
  assert.equal(existsSync(join(w.base, 'incoming', ID)), false);
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
  assert.equal(readlinkSync(join(w.base, 'current')), `releases/${ids[7]}`);
  assert.equal(
    readFileSync(join(w.base, 'shared/.env'), 'utf8'),
    'APP_KEY=from-shared\nAPP_ENV=production\n',
  );
});

test('finish: never removes what current points at or the release just older than it, however old', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6, 7, 8].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[1]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.deepEqual(
    names(join(w.base, 'releases')),
    ['placeholder', ...ids.slice(0, 2), ...ids.slice(3)].sort(),
  );
});

test('finish: when current is the newest, only the 5 newest stay, with nothing extra protected', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[5]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder', ...ids.slice(1)].sort());
});

test('finish: pruning a release does not follow its link into shared/', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  put(w.base, { 'shared/storage/logs/keep.log': 'kept\n' });
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[5]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(existsSync(join(w.base, 'releases', ids[0])), false);
  assert.equal(readFileSync(join(w.base, 'shared/storage/logs/keep.log'), 'utf8'), 'kept\n');
  assert.equal(
    readFileSync(join(w.base, 'shared/.env'), 'utf8'),
    'APP_KEY=from-shared\nAPP_ENV=production\n',
  );
});

test('finish: without the lock it removes only its own upload', (t) => {
  const w = world(t);
  const other = releaseId(9);
  const ids = [1, 2, 3, 4, 5, 6].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  put(w.base, { [`releases/${other}.partial/x`]: 'x\n' });
  upload(w, ID);
  upload(w, other);
  lockHeldBy(w, other, { run: '99-1' });

  const result = ok(server(w, ['finish', 'test', ID]));
  assert.match(result.stderr, /lock is not held by/);
  assert.equal(existsSync(join(w.base, 'incoming', ID)), false);
  assert.equal(
    existsSync(join(w.base, 'incoming', other)),
    true,
    'the other deploy keeps its upload',
  );
  assert.equal(
    existsSync(join(w.base, `releases/${other}.partial`)),
    true,
    'and its half-unpacked release',
  );
  assert.match(
    readFileSync(join(w.base, '.deploy.lock/holder'), 'utf8'),
    new RegExp(`^${other} run=99`),
  );
  assert.equal(names(join(w.base, 'releases')).length, 8, 'nothing pruned');
});

test('finish: with no lock at all it still succeeds and removes the upload', (t) => {
  const w = world(t);
  upload(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(existsSync(join(w.base, 'incoming', ID)), false);
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder']);
});

test('finish: with no current link at all, no release is removed', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6, 7].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  rmSync(join(w.base, 'current'));
  lockHeldBy(w, ID);
  const result = ok(server(w, ['finish', 'test', ID]));
  assert.match(result.stderr, /no release removed/);
  assert.equal(names(join(w.base, 'releases')).length, 8);
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
});

test('finish after a failed prepare: removes the upload and frees the lock, and the next prepare works', (t) => {
  const w = world(t);
  upload(w, ID);
  assert.equal(server(w, ['prepare', 'test', ID], { STUB_FAIL: 'doctor' }).status, 1);
  assert.equal(
    existsSync(join(w.base, '.deploy.lock')),
    true,
    'the failed prepare still holds the lock',
  );
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
  assert.equal(existsSync(join(w.base, 'incoming', ID)), false);

  const next = releaseId(11);
  upload(w, next);
  ok(server(w, ['prepare', 'test', next]));
});

test('a whole deploy: prepare, switch, finish, with prod as the environment', (t) => {
  const w = world(t, 'prod');
  upload(w, ID);
  ok(server(w, ['prepare', 'prod', ID]));
  assert.equal(ok(server(w, ['switch', 'prod', ID])).stdout, 'releases/placeholder\n');
  ok(server(w, ['finish', 'prod', ID]));
  assert.equal(readlinkSync(join(w.base, 'current')), `releases/${ID}`);
  assert.equal(readFileSync(join(w.base, 'current/RELEASE'), 'utf8'), `${ID}\n`);
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
  assert.deepEqual(names(join(w.base, 'releases')), [ID, 'placeholder']);
});

// ── rollback.sh ─────────────────────────────────────────────────────────────

test('rollback: moves current back to the release it replaced', (t) => {
  const w = world(t);
  const old = releaseId(9);
  seed(w, old);
  seed(w, ID);
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ID}`, join(w.base, 'current'));
  ok(rollback(w, ['test', `releases/${old}`]));
  assert.equal(readlinkSync(join(w.base, 'current')), `releases/${old}`);
  assert.equal(existsSync(join(w.base, 'current.next')), false);
  assert.equal(
    existsSync(join(w.base, 'releases', ID)),
    true,
    'the failed release is kept to look at',
  );
});

test('rollback: goes back to the placeholder, which is not a release id', (t) => {
  const w = world(t);
  seed(w, ID);
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ID}`, join(w.base, 'current'));
  ok(rollback(w, ['test', 'releases/placeholder']));
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
});

test('rollback: works when sent over SSH as a script on stdin, with no server.sh anywhere', (t) => {
  const w = world(t, 'prod');
  seed(w, ID);
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ID}`, join(w.base, 'current'));
  const result = spawnSync('sh', ['-s', '--', 'prod', 'releases/placeholder'], {
    encoding: 'utf8',
    input: readFileSync(ROLLBACK),
    env: { PATH: process.env.PATH, HOME: w.home },
  });
  ok(result);
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
  assert.equal(existsSync(join(w.base, 'incoming')), true);
});

test('rollback: an environment, target or folder that is not what it should be changes nothing', (t) => {
  const w = world(t);
  seed(w, ID);
  const cases = [
    [],
    ['test'],
    ['production', 'releases/placeholder'],
    ['../test', 'releases/placeholder'],
    ['test', 'placeholder'],
    ['test', `/home/x/releases/${ID}`],
    ['test', 'releases/'],
    ['test', 'releases/..'],
    ['test', 'releases/../shared'],
    ['test', 'releases/.hidden'],
    ['test', `releases/${ID}/..`],
    ['test', `releases/x y`],
    ['test', `releases/missing`],
    ['test', 'other/placeholder'],
  ];
  for (const args of cases) {
    const result = rollback(w, args);
    assert.equal(result.status, 2, JSON.stringify(args));
  }
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
  assert.equal(existsSync(join(w.base, 'current.next')), false);
});

test('rollback: without HOME nothing runs', (t) => {
  const w = world(t);
  const result = spawnSync('sh', [ROLLBACK, 'test', 'releases/placeholder'], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  });
  assert.equal(result.status, 2);
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
});

// ── What the reviews of the first draft showed ──────────────────────────────

function mvCalls(w) {
  return existsSync(`${w.log}.mv`) ? readFileSync(`${w.log}.mv`, 'utf8').trim().split('\n') : [];
}

test('switch and rollback move current with one rename: mv -T over the old link', (t) => {
  const w = world(t);
  const old = releaseId(9);
  seed(w, old);
  seed(w, ID);
  ok(server(w, ['switch', 'test', ID]));
  assert.deepEqual(mvCalls(w), ['-T current.next current']);
  rmSync(`${w.log}.mv`);
  ok(rollback(w, ['test', 'releases/placeholder']));
  assert.deepEqual(mvCalls(w), ['-T current.next current']);
});

test('switch: prints the old target before it changes anything, so a failed swap still reports it', (t) => {
  const w = world(t);
  seed(w, ID);
  mkdirSync(join(w.base, 'current.next'));
  const result = server(w, ['switch', 'test', ID]);
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, 'releases/placeholder\n');
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
});

test('switch: a current that rollback.sh could not restore is refused before anything moves', (t) => {
  const w = world(t);
  seed(w, ID);
  for (const text of [
    join(w.base, 'releases/placeholder'),
    'releases/placeholder/',
    './releases/placeholder',
    'releases/../releases/placeholder',
    'releases/.hidden',
    'placeholder',
  ]) {
    rmSync(join(w.base, 'current'));
    symlinkSync(text, join(w.base, 'current'));
    const result = server(w, ['switch', 'test', ID]);
    assert.equal(result.status, 1, text);
    assert.match(result.stderr, /rollback\.sh could not restore/);
    assert.equal(result.stdout, '', text);
    assert.equal(readlinkSync(join(w.base, 'current')), text, 'current is unchanged');
  }
});

test('switch: a current that is a folder or a file, not a link, is refused with a message', (t) => {
  const w = world(t);
  seed(w, ID);
  rmSync(join(w.base, 'current'));
  mkdirSync(join(w.base, 'current'));
  let result = server(w, ['switch', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not a link/);
  assert.equal(result.stdout, '');
  rmSync(join(w.base, 'current'), { recursive: true });
  writeFileSync(join(w.base, 'current'), 'x\n');
  result = server(w, ['switch', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not a link/);
});

test('switch: a release that never finished prepare (no .prepared marker) is refused', (t) => {
  const w = world(t);
  seed(w, ID, { prepared: false });
  const result = server(w, ['switch', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /never finished/);
  assert.equal(readlinkSync(join(w.base, 'current')), 'releases/placeholder');
});

test('prepare: marks the release .prepared only after the migration, and only then can it be switched to', (t) => {
  const w = world(t);
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID]));
  assert.equal(existsSync(join(w.base, 'releases', ID, '.prepared')), true);
  assert.equal(ok(server(w, ['switch', 'test', ID])).stdout, 'releases/placeholder\n');
});

test('prepare: a release left half built by a killed run is replaced, a finished one is not', (t) => {
  const w = world(t);
  const half = seed(w, ID, { prepared: false });
  writeFileSync(join(half, 'half-built.txt'), 'x\n');
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID]));
  assert.equal(existsSync(join(half, 'half-built.txt')), false);
  assert.equal(existsSync(join(half, '.prepared')), true);
  ok(server(w, ['finish', 'test', ID]));

  upload(w, ID);
  const again = server(w, ['prepare', 'test', ID]);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already exists/);
  assert.equal(existsSync(join(half, '.prepared')), true, 'a finished release is left alone');
});

test('prepare: a link (dangling or not) or a file named like the release is not replaced', (t) => {
  const w = world(t);
  upload(w, ID);
  const path = join(w.base, 'releases', ID);
  for (const make of [
    () => {
      symlinkSync('placeholder', path);
    },
    () => {
      symlinkSync('nowhere', path);
    },
    () => {
      writeFileSync(path, 'a file\n');
    },
  ]) {
    make();
    const result = server(w, ['prepare', 'test', ID]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /already exists/);
    assert.equal(lstatSync(path).isDirectory(), false, 'still what it was');
    rmSync(join(w.base, '.deploy.lock'), { recursive: true });
    rmSync(path);
  }
});

test('prepare: the release folder is 755 even when the archive says otherwise, and files keep the umask of 022', (t) => {
  const w = world(t);
  upload(w, ID);
  const result = spawnSync(
    'sh',
    ['-c', 'umask 077; exec sh "$0" "$@"', SERVER, 'prepare', 'test', ID],
    {
      encoding: 'utf8',
      env: { PATH: `${w.bin}:${process.env.PATH}`, HOME: w.home, STUB_LOG: w.log },
    },
  );
  ok(result);
  assert.equal(statSync(join(w.base, 'releases', ID)).mode & 0o777, 0o755);
  assert.equal(statSync(join(w.base, 'shared/storage/logs')).mode & 0o777, 0o755);
});

test('prepare: what php prints stays off stdout, which callers capture', (t) => {
  const w = world(t);
  upload(w, ID);
  const result = ok(server(w, ['prepare', 'test', ID]));
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /php says hello on stdout/);
});

test('lock: a lock folder with no holder file is reported as such, and finish leaves it alone', (t) => {
  const w = world(t);
  upload(w, ID);
  mkdirSync(join(w.base, '.deploy.lock'));
  const result = server(w, ['prepare', 'test', ID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no holder file/);
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(existsSync(join(w.base, '.deploy.lock')), true);
});

test('lock: a folder that cannot make the lock says so instead of blaming another deploy', (t) => {
  const w = world(t);
  upload(w, ID);
  if (process.getuid?.() === 0) {
    t.skip('root can write anywhere');
    return;
  }
  execFileSync('chmod', ['555', w.base]);
  try {
    const result = server(w, ['prepare', 'test', ID]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /could not create/);
    assert.doesNotMatch(result.stderr, /another deploy/);
  } finally {
    execFileSync('chmod', ['755', w.base]);
  }
});

test('lock: the run id and attempt are written as the run token, and a hostile value falls back to manual', (t) => {
  const w = world(t);
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID], { GITHUB_RUN_ID: '123\nfake', GITHUB_RUN_ATTEMPT: '2' }));
  const holder = readFileSync(join(w.base, '.deploy.lock/holder'), 'utf8');
  assert.equal(holder.split('\n').length, 2, 'one line');
  assert.match(holder, new RegExp(`^${ID} run=manual-1 pid=`));
  rmSync(join(w.base, '.deploy.lock'), { recursive: true });
  rmSync(join(w.base, 'releases', ID), { recursive: true });
  upload(w, ID);
  ok(server(w, ['prepare', 'test', ID], { GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '2' }));
  assert.match(readFileSync(join(w.base, '.deploy.lock/holder'), 'utf8'), /^\S+ run=123-2 /);
});

test('finish: another attempt of the same run, or a prepare still running, is left alone, upload and lock included', (t) => {
  const w = world(t);
  upload(w, ID);
  lockHeldBy(w, ID, { run: '123-1' });
  let result = ok(
    server(w, ['finish', 'test', ID], { GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '2' }),
  );
  assert.match(result.stderr, /belongs to another run of/);
  assert.equal(existsSync(join(w.base, 'incoming', ID, `${ID}.tar.gz`)), true);
  assert.equal(existsSync(join(w.base, '.deploy.lock/holder')), true);

  rmSync(join(w.base, '.deploy.lock'), { recursive: true });
  const child = spawn('sleep', ['30']);
  t.after(() => {
    child.kill();
  });
  lockHeldBy(w, ID, { pid: String(child.pid) });
  result = ok(server(w, ['finish', 'test', ID]));
  assert.match(result.stderr, /still running/);
  assert.equal(existsSync(join(w.base, 'incoming', ID, `${ID}.tar.gz`)), true);
  assert.equal(existsSync(join(w.base, '.deploy.lock/holder')), true);
});

test('finish: a release made read-only does not stop it, and the lock is freed', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  mkdirSync(join(w.base, 'releases', ids[0], 'admin'));
  writeFileSync(join(w.base, 'releases', ids[0], 'admin/index.html'), 'x\n');
  execFileSync('chmod', ['555', join(w.base, 'releases', ids[0], 'admin')]);
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[5]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(existsSync(join(w.base, 'releases', ids[0])), false);
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
});

test('finish: a link, a file or a folder with spaces named like a release is neither counted nor removed', (t) => {
  const w = world(t);
  const ids = [3, 4, 5, 6, 7, 8].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  symlinkSync('placeholder', join(w.base, 'releases', releaseId(1)));
  writeFileSync(join(w.base, 'releases', releaseId(2)), 'a file\n');
  mkdirSync(join(w.base, 'releases', `${releaseId(1, 'bbbbbbbbbbbb')} x`));
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[5]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(existsSync(join(w.base, 'releases', ids[0])), false, 'the oldest real release went');
  for (const keep of [
    releaseId(1),
    releaseId(2),
    `${releaseId(1, 'bbbbbbbbbbbb')} x`,
    ...ids.slice(1),
  ]) {
    assert.equal(
      existsSync(join(w.base, 'releases', keep)) ||
        lstatSync(join(w.base, 'releases', keep), { throwIfNoEntry: false }) !== undefined,
      true,
      keep,
    );
  }
});

test('finish: when current is not a plain releases/<name> link, no release is removed', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6, 7].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  for (const text of [
    `releases/${ids[2]}/`,
    join(w.base, 'releases', ids[2]),
    `./releases/${ids[2]}`,
  ]) {
    rmSync(join(w.base, 'current'));
    symlinkSync(text, join(w.base, 'current'));
    lockHeldBy(w, ID);
    const result = ok(server(w, ['finish', 'test', ID]));
    assert.match(result.stderr, /no release removed/);
    assert.equal(names(join(w.base, 'releases')).length, 8, text);
    assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
  }
});

test('finish: pruning leaves the modes of what shared/ holds as they were', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  execFileSync('chmod', ['600', join(w.base, 'shared/.env')]);
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[5]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  ok(server(w, ['finish', 'test', ID]));
  assert.equal(statSync(join(w.base, 'shared/.env')).mode & 0o777, 0o600);
  assert.equal(statSync(join(w.base, 'shared')).mode & 0o200, 0o200);
});

test('rollback: a target with a trailing slash or a path in front is refused', (t) => {
  const w = world(t);
  for (const target of [
    'releases/placeholder/',
    './releases/placeholder',
    'releases/place holder',
  ]) {
    assert.equal(rollback(w, ['test', target]).status, 2, target);
  }
});

/** The state a deploy of ID finds: C (day 2) is live, four rolled-back releases are newer, ID is prepared. */
function deployAfterFailures(w) {
  const old = releaseId(2);
  for (const day of [1, 2, 3, 4, 5, 6]) {
    seed(w, releaseId(day));
  }
  seed(w, ID);
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${old}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  return old;
}

test('switch: records the release it replaced in the lock, and finish keeps it however many failed releases are newer', (t) => {
  const w = world(t);
  const old = deployAfterFailures(w);
  ok(server(w, ['switch', 'test', ID]));
  assert.equal(readFileSync(join(w.base, '.deploy.lock/previous'), 'utf8'), `releases/${old}\n`);
  ok(server(w, ['finish', 'test', ID]));
  const kept = names(join(w.base, 'releases'));
  assert.ok(kept.includes(old), 'the release the deploy replaced was removed');
  assert.deepEqual(
    kept,
    ['placeholder', ...[3, 4, 5, 6].map((day) => releaseId(day)), old, ID].sort(),
  );
  assert.equal(
    existsSync(join(w.base, '.deploy.lock')),
    false,
    'the lock, with its record, is gone',
  );
});

test('switch: leaves a lock held by another release without a record', (t) => {
  const w = world(t);
  seed(w, ID);
  lockHeldBy(w, releaseId(11));
  ok(server(w, ['switch', 'test', ID]));
  assert.equal(existsSync(join(w.base, '.deploy.lock/previous')), false);
});

test('finish: a record in the lock that is not a plain releases/<name> protects nothing and breaks nothing', (t) => {
  const w = world(t);
  const ids = [1, 2, 3, 4, 5, 6, 7].map((day) => releaseId(day));
  for (const id of ids) {
    seed(w, id);
  }
  rmSync(join(w.base, 'current'));
  symlinkSync(`releases/${ids[6]}`, join(w.base, 'current'));
  lockHeldBy(w, ID);
  writeFileSync(join(w.base, '.deploy.lock/previous'), 'releases/../shared\n');
  ok(server(w, ['finish', 'test', ID]));
  assert.deepEqual(names(join(w.base, 'releases')), ['placeholder', ...ids.slice(2)].sort());
  assert.equal(existsSync(join(w.base, 'shared/.env')), true);
});

test('finish: works when sent over SSH as a script on stdin, with no server.sh uploaded', (t) => {
  const w = world(t);
  seed(w, ID);
  lockHeldBy(w, ID);
  upload(w, ID);
  rmSync(join(w.base, 'incoming', ID, `${ID}.tar.gz`));
  const result = spawnSync('sh', ['-s', '--', 'finish', 'test', ID], {
    encoding: 'utf8',
    input: readFileSync(SERVER),
    env: { PATH: process.env.PATH, HOME: w.home },
  });
  ok(result);
  assert.equal(existsSync(join(w.base, 'incoming', ID)), false);
  assert.equal(existsSync(join(w.base, '.deploy.lock')), false);
});
