// deploy-workflow.test.mjs — tests for .github/workflows/deploy.yml.
// Why: the workflow holds the deploy key and decides whether a release stays live, and a
// workflow only runs for real on the host. These tests state what it must keep: who can
// trigger it, which job holds the secrets, what runs on the runner, which step order and
// conditions give the rollback (phase-1.md §6.7 "deploy.yml", R43, R44). They also run
// its shell steps against a stand-in `ssh`, so a wrong command or a parse of the server's
// answer fails here and not on the first deploy.
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`). There is no
// YAML parser in the repository, so the file is read line by line: jobs are the keys
// two spaces in, steps start with `      - `. Nothing here needs a network, a host or PHP.
// The last test holds ci.yml's test archive to the same site name and logo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSettings } from './build-release.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const WORKFLOW = join(ROOT, '.github/workflows/deploy.yml');
const ID = '20261210T181500Z-a32ece2f1c3b';
const OLD = 'releases/20261201T090000Z-0123456789ab';

// ---- reading the workflow ------------------------------------------------------------

function load() {
  assert.ok(existsSync(WORKFLOW), '.github/workflows/deploy.yml does not exist');
  const lines = readFileSync(WORKFLOW, 'utf8').split('\n');
  const code = lines.filter((line) => !/^\s*#/.test(line));
  const jobs = {};
  let job = null;
  let step = null;
  let inJobs = false;
  for (const line of code) {
    if (/^jobs:\s*$/.test(line)) {
      inJobs = true;
      continue;
    }
    if (!inJobs) continue;
    const start = /^ {2}([a-z][\w-]*):\s*$/.exec(line);
    if (start) {
      job = { name: start[1], lines: [], steps: [] };
      jobs[job.name] = job;
      step = null;
    }
    if (job === null) continue;
    job.lines.push(line);
    if (/^ {6}- /.test(line)) {
      step = { lines: [] };
      job.steps.push(step);
    }
    if (step !== null) step.lines.push(line);
  }
  return { lines: code, text: code.join('\n'), jobs };
}

/** A step's key (`id`, `if`, `uses`, …) as written, or undefined. */
function field(step, key) {
  for (const line of step.lines) {
    const m = new RegExp(`^(?: {6}- | {8})${key}:\\s*(.*)$`).exec(line);
    if (m) return m[1].trim();
  }
  return undefined;
}

/** A step's shell script, with the YAML indentation removed. */
function script(step) {
  const at = step.lines.findIndex((line) => /^(?: {6}- | {8})run:/.test(line));
  if (at === -1) return '';
  const value = /run:\s*(.*)$/.exec(step.lines[at])[1].trim();
  if (!/^[|>][-+]?$/.test(value)) return value;
  const body = [];
  for (const line of step.lines.slice(at + 1)) {
    if (line.trim() !== '' && !line.startsWith(' '.repeat(10))) break;
    body.push(line.slice(10));
  }
  return body.join('\n');
}

function stepById(jobs, jobName, id) {
  const step = jobs[jobName].steps.find((s) => field(s, 'id') === id);
  assert.ok(step, `step "${id}" is missing from the ${jobName} job`);
  return step;
}

// ---- running a step's shell against stand-ins ------------------------------------------

/** A scratch folder with a `bin/` of stand-in commands that record what they were called with. */
function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-workflow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  for (const name of ['ssh', 'scp']) {
    writeFileSync(
      join(bin, name),
      [
        '#!/bin/sh',
        `printf '%s\\n' "$@" > "$SANDBOX/${name}-args"`,
        `cat > "$SANDBOX/${name}-stdin"`,
        `printf '%s' "\${STUB_${name.toUpperCase()}_OUTPUT:-}"`,
        `exit "\${STUB_${name.toUpperCase()}_STATUS:-0}"`,
        '',
      ].join('\n'),
    );
    chmodSync(join(bin, name), 0o755);
  }
  return {
    dir,
    output: join(dir, 'github-output'),
    githubEnv: join(dir, 'github-env'),
    /** What the stand-in `name` was called with, one argument per line, or null if never called. */
    args(name) {
      const file = join(dir, `${name}-args`);
      return existsSync(file) ? readFileSync(file, 'utf8').trimEnd().split('\n') : null;
    },
    stdin(name) {
      return readFileSync(join(dir, `${name}-stdin`), 'utf8');
    },
  };
}

/** Runs a step's script the way Actions does (`bash -eo pipefail`) and returns the result. */
function runScript(box, source, env = {}, cwd = box.dir) {
  writeFileSync(box.output, '');
  writeFileSync(box.githubEnv, '');
  return spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', source], {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: `${join(box.dir, 'bin')}:${process.env.PATH}`,
      HOME: box.dir,
      SANDBOX: box.dir,
      RUNNER_TEMP: box.dir,
      GITHUB_OUTPUT: box.output,
      GITHUB_ENV: box.githubEnv,
      ...env,
    },
  });
}

function outputs(box) {
  return Object.fromEntries(
    readFileSync(box.output, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  );
}

const DEPLOY_ENV = {
  SERVER_ENV: 'test',
  RELEASE_ID: ID,
  GITHUB_RUN_ID: '123456',
  GITHUB_RUN_ATTEMPT: '2',
  SSH_CONFIG: '/ssh-config',
};

// ---- what the file must say ------------------------------------------------------------

test('it starts only on a push to staging or main, or by hand', () => {
  const { text } = load();
  const block = text.slice(text.indexOf('\non:'), text.indexOf('\npermissions:'));
  const branches = /branches:\s*\[([^\]]*)\]/
    .exec(block)?.[1]
    .split(',')
    .map((b) => b.trim());
  assert.deepEqual(branches, ['staging', 'main']);
  assert.match(block, /^ {2}workflow_dispatch:/m);
  assert.doesNotMatch(block, /pull_request|schedule|workflow_run|issue_comment/);
});

test('it reads the repository and nothing else, anywhere', () => {
  const { text } = load();
  assert.match(text, /^permissions:\n {2}contents: read\n/m);
  assert.equal(text.match(/^\s*permissions:/gm).length, 1);
  assert.doesNotMatch(text, /:\s*write\b/);
});

test('both jobs refuse to run in a fork and time out after 15 minutes', () => {
  const { jobs } = load();
  assert.deepEqual(Object.keys(jobs), ['build', 'deploy']);
  for (const job of Object.values(jobs)) {
    assert.ok(
      job.lines.includes("    if: github.repository == 'chapelcore/chapelcore'"),
      `${job.name} has no repository guard`,
    );
    assert.ok(job.lines.includes('    timeout-minutes: 15'), `${job.name} has no 15-minute limit`);
  }
});

test('only the deploy job has an environment, and only its ssh step reads secrets', () => {
  const { jobs, text } = load();
  assert.ok(!jobs.build.lines.some((line) => /^ {4}environment:/.test(line)));
  assert.ok(jobs.deploy.lines.some((line) => /^ {4}environment:/.test(line)));
  assert.ok(!jobs.build.lines.some((line) => line.includes('secrets.')));
  const readers = jobs.deploy.steps.filter((s) => s.lines.some((l) => l.includes('secrets.')));
  assert.deepEqual(
    readers.map((s) => field(s, 'id')),
    ['ssh'],
  );
  // Not one mention of `secrets` anywhere else: a job-level or workflow-level `env:`, or
  // toJSON(secrets), would hand the key to every step.
  const sshStep = stepById(jobs, 'deploy', 'ssh');
  const mentions = (lines) => lines.filter((line) => /\bsecrets\b/.test(line));
  assert.deepEqual(mentions(text.split('\n')), mentions(sshStep.lines));
  const names = [...text.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(names)].sort(), [
    'DEPLOY_SSH_HOST',
    'DEPLOY_SSH_KEY',
    'DEPLOY_SSH_KNOWN_HOSTS',
    'DEPLOY_SSH_PORT',
    'DEPLOY_SSH_USER',
  ]);
});

test('runs of one environment queue as a whole, so the newest push is deployed last; a running deploy is never canceled', () => {
  const { jobs, text } = load();
  assert.match(
    text,
    /^concurrency:\n {2}group: deploy-\$\{\{ github\.ref == 'refs\/heads\/main' && 'production' \|\| 'test' \}\}\n {2}cancel-in-progress: false\n/m,
  );
  for (const job of Object.values(jobs)) {
    assert.ok(
      !job.lines.some((line) => /^ {4}concurrency:/.test(line)),
      `${job.name} has its own concurrency`,
    );
  }
});

test('no run step puts a ${{ }} value in its script, and none traces its commands', () => {
  const { jobs } = load();
  for (const job of Object.values(jobs)) {
    for (const step of job.steps) {
      const source = script(step);
      assert.doesNotMatch(
        source,
        /\$\{\{/,
        `${field(step, 'id') ?? field(step, 'name')} has an expression in its script`,
      );
      assert.doesNotMatch(source, /set\s+-\w*x|bash\s+-\w*x|xtrace/);
    }
  }
});

test('every checkout leaves no credentials in the repository', () => {
  const { jobs } = load();
  const checkouts = Object.values(jobs).flatMap((job) =>
    job.steps.filter((s) => (field(s, 'uses') ?? '').startsWith('actions/checkout@')),
  );
  assert.equal(checkouts.length, 2);
  for (const step of checkouts) {
    assert.ok(step.lines.some((line) => /^ {10}persist-credentials: false$/.test(line)));
  }
});

test('the deploy job checks out only scripts/deploy and runs nothing installed from npm or Composer', () => {
  const { jobs } = load();
  const deploy = jobs.deploy.steps;
  const checkout = deploy.find((s) => (field(s, 'uses') ?? '').startsWith('actions/checkout@'));
  const patterns = checkout.lines
    .slice(checkout.lines.findIndex((l) => l.includes('sparse-checkout: |')) + 1)
    .filter((l) => l.startsWith(' '.repeat(12)))
    .map((l) => l.trim());
  assert.deepEqual(patterns, ['/scripts/deploy/', '/.nvmrc']);
  assert.ok(checkout.lines.some((l) => l.trim() === 'sparse-checkout-cone-mode: false'));
  for (const step of deploy) {
    assert.doesNotMatch(field(step, 'uses') ?? '', /setup-js|setup-php|setup-pnpm|pnpm\/action/);
    assert.doesNotMatch(script(step), /\b(pnpm|npm|npx|yarn|corepack|composer|php)\b/);
  }
});

test('the artifact the build uploads is the one the deploy downloads', () => {
  const { jobs } = load();
  const nameOf = (job, action) => {
    const step = jobs[job].steps.find((s) => (field(s, 'uses') ?? '').startsWith(action));
    return step?.lines.find((l) => /^ {10}name:/.test(l))?.trim();
  };
  assert.ok(nameOf('build', 'actions/upload-artifact@'));
  assert.equal(
    nameOf('deploy', 'actions/download-artifact@'),
    nameOf('build', 'actions/upload-artifact@'),
  );
});

test('the deploy job runs in order: check, key, upload, prepare, read current, switch, poll, verify, rollback, tidy, key removal', () => {
  const { jobs } = load();
  const ids = jobs.deploy.steps.map((s) => field(s, 'id')).filter(Boolean);
  assert.deepEqual(ids, [
    'files',
    'ssh',
    'upload',
    'prepare',
    'current',
    'switch',
    'poll',
    'verify',
    'rollback',
    'gone',
    'finish',
    'cleanup',
  ]);
  const has = (id, pattern) => assert.match(script(stepById(jobs, 'deploy', id)), pattern, id);
  has('prepare', /server\.sh prepare/);
  has('current', /readlink 'chapelcore\/\$SERVER_ENV\/current'/);
  has('switch', /server\.sh' switch/);
  has('poll', /check-deploy\.mjs poll "\$RELEASE_ID"/);
  has('verify', /check-deploy\.mjs verify "\$RELEASE_ID" --env "\$ENVIRONMENT"/);
  has('rollback', /rollback\.sh/);
  has('gone', /check-deploy\.mjs poll-gone "\$RELEASE_ID"/);
  has('finish', /sh -s -- finish .* < scripts\/deploy\/server\.sh/);
  has('cleanup', /rm -rf "\$RUNNER_TEMP\/deploy-ssh"/);
});

test('the rollback runs after a failure or a cancel once the switch was attempted, even if it did not finish; the tidy-up and key removal always run', () => {
  const { jobs } = load();
  const ifOf = (id) => field(stepById(jobs, 'deploy', id), 'if');
  assert.equal(
    ifOf('rollback'),
    "(failure() || cancelled()) && steps.prepare.outcome == 'success' && steps.switch.outcome != 'skipped'",
  );
  assert.equal(ifOf('gone'), "(failure() || cancelled()) && steps.rollback.outcome == 'success'");
  assert.equal(ifOf('finish'), "always() && steps.ssh.outcome == 'success'");
  assert.equal(ifOf('cleanup'), 'always()');
  for (const id of ['files', 'ssh', 'upload', 'prepare', 'current', 'switch', 'poll', 'verify']) {
    assert.equal(ifOf(id), undefined, `${id} must run only while everything before it passed`);
  }
});

// ---- the shell in its steps ------------------------------------------------------------

test('target: staging deploys test; main deploys production', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'build', 'target'));
  const cases = [
    [
      'refs/heads/staging',
      'test',
      'test',
      'https://api.test.libbynaz.org',
      'https://test.libbynaz.org',
      'true',
    ],
    [
      'refs/heads/main',
      'production',
      'prod',
      'https://api.libbynaz.org',
      'https://libbynaz.org',
      'false',
    ],
  ];
  for (const [ref, environment, serverEnv, apiBase, siteUrl, web] of cases) {
    const box = sandbox(t);
    const result = runScript(box, source, { REF: ref });
    assert.equal(result.status, 0, `${ref}: ${result.stderr}`);
    const out = outputs(box);
    assert.equal(out.environment, environment, ref);
    assert.equal(out.server_env, serverEnv, ref);
    assert.equal(out.api_base, apiBase, ref);
    assert.equal(out.site_url, siteUrl, ref);
    assert.equal(out.deploy_web, web, ref);
    // the same church in both (phase-2.md §6.5), and the build accepts the pair
    assert.equal(out.site_name, 'Libby Church of the Nazarene', ref);
    assert.equal(out.site_logo, 'libby', ref);
    assert.doesNotThrow(() =>
      parseSettings(['--env', environment], {
        CHAPELCORE_API_BASE: out.api_base,
        CHAPELCORE_SITE_NAME: out.site_name,
        CHAPELCORE_SITE_LOGO: out.site_logo,
        CHAPELCORE_DEPLOY_WEB: out.deploy_web,
      }),
    );
  }
});

test('build: the archive step is given the site name and logo the branch chose', () => {
  const { jobs } = load();
  const step = jobs.build.steps.find((s) => script(s).includes('pnpm deploy:build'));
  assert.ok(step, 'no step runs pnpm deploy:build');
  for (const [variable, output] of [
    ['CHAPELCORE_SITE_NAME', 'site_name'],
    ['CHAPELCORE_SITE_LOGO', 'site_logo'],
  ]) {
    assert.ok(
      step.lines.includes(`          ${variable}: \${{ steps.target.outputs.${output} }}`),
      variable,
    );
  }
});

test('target: any other branch, a tag or a pull request ref stops at once and says why', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'build', 'target'));
  for (const ref of [
    'refs/heads/dev',
    'refs/heads/feature/other',
    'refs/heads/feature/phase-1-9-deploy-workflow',
    'refs/heads/staging-2',
    'refs/tags/v1.0.0',
    'refs/pull/7/merge',
    '',
  ]) {
    const box = sandbox(t);
    const result = runScript(box, source, { REF: ref });
    assert.notEqual(result.status, 0, `"${ref}" was accepted`);
    assert.match(result.stdout, /::error::Nothing deploys from /);
    assert.equal(readFileSync(box.output, 'utf8'), '', 'nothing may be chosen for it');
  }
});

/** A folder shaped like the downloaded artifact, with real checksums. */
function artifact(box, { id = ID } = {}) {
  const dir = join(box.dir, 'release');
  mkdirSync(dir);
  writeFileSync(join(dir, `${id}.tar.gz`), 'archive bytes');
  writeFileSync(join(dir, 'server.sh'), '#!/bin/sh\n');
  const sums = spawnSync('sha256sum', [`${id}.tar.gz`, 'server.sh'], {
    cwd: dir,
    encoding: 'utf8',
  });
  writeFileSync(join(dir, 'checksums.sha256'), sums.stdout);
  const own = spawnSync('sha256sum', ['checksums.sha256'], { cwd: dir, encoding: 'utf8' });
  return { dir, expected: own.stdout.split(' ')[0] };
}

const PAIR = { ENVIRONMENT: 'test', SERVER_ENV: 'test' };

test('files: passes when the folder holds exactly the three files and every checksum matches', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'files'));
  const box = sandbox(t);
  const { dir, expected } = artifact(box);
  const result = runScript(
    box,
    source,
    { ...PAIR, RELEASE_ID: ID, EXPECTED_SHA256: expected },
    dir,
  );
  assert.equal(result.status, 0, result.stderr + result.stdout);
});

test('files: stops on a changed archive, a changed checksum file, a missing or extra file, or a bad id', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'files'));
  const fails = (label, change, env = {}) => {
    const box = sandbox(t);
    const art = artifact(box);
    change?.(art.dir);
    const result = runScript(
      box,
      source,
      { ...PAIR, RELEASE_ID: ID, EXPECTED_SHA256: art.expected, ...env },
      art.dir,
    );
    assert.notEqual(result.status, 0, label);
  };
  fails('archive changed', (dir) => writeFileSync(join(dir, `${ID}.tar.gz`), 'other bytes'));
  fails('checksum file changed to match', (dir) => {
    const sums = spawnSync('sha256sum', ['server.sh'], { cwd: dir, encoding: 'utf8' });
    writeFileSync(join(dir, 'checksums.sha256'), sums.stdout);
  });
  fails('the build job reported another checksum', null, { EXPECTED_SHA256: 'a'.repeat(64) });
  fails('no checksum reported', null, { EXPECTED_SHA256: '' });
  fails('server.sh missing', (dir) => rmSync(join(dir, 'server.sh')));
  fails('an extra file', (dir) => writeFileSync(join(dir, 'extra.sh'), 'x'));
  for (const [environment, serverEnv] of [
    ['production', 'test'],
    ['test', 'prod'],
    ['production', ''],
    ['', 'test'],
    ['test', 'test/../prod'],
    ['staging', 'test'],
  ]) {
    fails(`environment "${environment}" with folder "${serverEnv}"`, null, {
      ENVIRONMENT: environment,
      SERVER_ENV: serverEnv,
    });
  }
  const production = sandbox(t);
  const art = artifact(production);
  const accepted = runScript(
    production,
    source,
    {
      ENVIRONMENT: 'production',
      SERVER_ENV: 'prod',
      RELEASE_ID: ID,
      EXPECTED_SHA256: art.expected,
    },
    art.dir,
  );
  assert.equal(accepted.status, 0, accepted.stderr + accepted.stdout);
  for (const id of [
    '../escape',
    '20261210T181500Z-A32ECE2F1C3B',
    '20261210T181500Z-a32ece2f1c3',
    '',
  ]) {
    fails(`id "${id}"`, null, { RELEASE_ID: id });
  }
});

const SECRETS = {
  DEPLOY_SSH_HOST: 'server.example.test',
  DEPLOY_SSH_PORT: '21098',
  DEPLOY_SSH_USER: 'cpaneluser',
  DEPLOY_SSH_KEY: '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----',
  DEPLOY_SSH_KNOWN_HOSTS: '[server.example.test]:21098 ssh-ed25519 AAAAC3Nza',
};

test('ssh: writes a private key, the pinned host and strict settings, and tells later steps where', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'ssh'));
  const box = sandbox(t);
  const result = runScript(box, source, SECRETS);
  assert.equal(result.status, 0, result.stderr);
  const dir = join(box.dir, 'deploy-ssh');
  assert.equal(statSync(join(dir, 'key')).mode & 0o777, 0o600);
  assert.equal(readFileSync(join(dir, 'key'), 'utf8'), `${SECRETS.DEPLOY_SSH_KEY}\n`);
  assert.equal(
    readFileSync(join(dir, 'known_hosts'), 'utf8'),
    `${SECRETS.DEPLOY_SSH_KNOWN_HOSTS}\n`,
  );
  const config = readFileSync(join(dir, 'config'), 'utf8');
  for (const line of [
    'Host deploy',
    '  HostName server.example.test',
    '  Port 21098',
    '  User cpaneluser',
    `  IdentityFile ${dir}/key`,
    '  IdentitiesOnly yes',
    `  UserKnownHostsFile ${dir}/known_hosts`,
    '  GlobalKnownHostsFile /dev/null',
    '  StrictHostKeyChecking yes',
    '  BatchMode yes',
  ]) {
    assert.ok(config.split('\n').includes(line), `the config lacks "${line}"`);
  }
  assert.equal(readFileSync(box.githubEnv, 'utf8'), `SSH_CONFIG=${dir}/config\n`);
  assert.doesNotMatch(result.stdout + result.stderr, /abc|BEGIN OPENSSH/);
});

test('ssh: stops, without printing a secret, when one is missing or a value is not what it claims to be', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'ssh'));
  for (const name of Object.keys(SECRETS)) {
    const box = sandbox(t);
    const result = runScript(box, source, { ...SECRETS, [name]: '' });
    assert.notEqual(result.status, 0, `${name} empty was accepted`);
    assert.match(result.stdout, new RegExp(`${name} is not set`));
  }
  const bad = {
    DEPLOY_SSH_PORT: ['22; rm -rf /', '22 ', 'abc'],
    DEPLOY_SSH_HOST: ['host name', 'host\nProxyCommand evil', 'a;b', '$(id)'],
    DEPLOY_SSH_USER: ['user name', 'user\nPort 1'],
  };
  for (const [name, values] of Object.entries(bad)) {
    for (const value of values) {
      const box = sandbox(t);
      const result = runScript(box, source, { ...SECRETS, [name]: value });
      assert.notEqual(result.status, 0, `${name}=${JSON.stringify(value)} was accepted`);
      assert.ok(!existsSync(join(box.dir, 'deploy-ssh', 'config')), 'no config may be written');
    }
  }
});

test('upload: makes the incoming folder and copies exactly the three files into it', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'upload'));
  const box = sandbox(t);
  const result = runScript(box, source, DEPLOY_ENV);
  assert.equal(result.status, 0, result.stderr);
  const remote = `chapelcore/test/incoming/${ID}`;
  assert.deepEqual(box.args('ssh'), ['-F', '/ssh-config', 'deploy', `mkdir -p '${remote}'`]);
  assert.deepEqual(box.args('scp'), [
    '-F',
    '/ssh-config',
    `release/${ID}.tar.gz`,
    'release/server.sh',
    'release/checksums.sha256',
    `deploy:${remote}/`,
  ]);
});

test('prepare runs the uploaded server.sh, and finish runs the checked-out one, both with the run and attempt that hold the lock', (t) => {
  const { jobs } = load();
  const remote = `chapelcore/test/incoming/${ID}`;
  const ids = "GITHUB_RUN_ID='123456' GITHUB_RUN_ATTEMPT='2'";

  const prepare = sandbox(t);
  assert.equal(
    runScript(prepare, script(stepById(jobs, 'deploy', 'prepare')), DEPLOY_ENV).status,
    0,
  );
  assert.deepEqual(prepare.args('ssh'), [
    '-F',
    '/ssh-config',
    'deploy',
    `cd '${remote}' && sha256sum -c checksums.sha256 && ${ids} sh server.sh prepare 'test' '${ID}'`,
  ]);

  // finish must not depend on the upload: it may be missing, cut short or just have failed its checksum.
  const finish = sandbox(t);
  assert.equal(
    runScript(finish, script(stepById(jobs, 'deploy', 'finish')), DEPLOY_ENV, ROOT).status,
    0,
  );
  assert.deepEqual(finish.args('ssh'), [
    '-F',
    '/ssh-config',
    'deploy',
    `${ids} sh -s -- finish 'test' '${ID}'`,
  ]);
  assert.equal(finish.stdin('ssh'), readFileSync(join(ROOT, 'scripts/deploy/server.sh'), 'utf8'));
});

test('current: reads where current points before anything changes, and keeps the last line printed', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'current'));
  const box = sandbox(t);
  const result = runScript(box, source, {
    ...DEPLOY_ENV,
    STUB_SSH_OUTPUT: `Welcome back\n${OLD}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(outputs(box).old_target, OLD);
  assert.deepEqual(box.args('ssh'), [
    '-F',
    '/ssh-config',
    'deploy',
    "readlink 'chapelcore/test/current'",
  ]);
});

test('current: accepts the placeholder and refuses anything that is not a plain release folder, so nothing is switched', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'current'));
  const ok = sandbox(t);
  assert.equal(
    runScript(ok, source, { ...DEPLOY_ENV, STUB_SSH_OUTPUT: 'releases/placeholder\n' }).status,
    0,
  );
  assert.equal(outputs(ok).old_target, 'releases/placeholder');
  for (const answer of [
    '',
    'current',
    'releases/',
    'releases/..',
    'releases/.hidden',
    'releases/a/b',
    'releases/a b',
    'releases/a;b',
    '/etc/passwd',
    'releases/a\nrm -rf /',
  ]) {
    const box = sandbox(t);
    const result = runScript(box, source, { ...DEPLOY_ENV, STUB_SSH_OUTPUT: answer });
    assert.notEqual(result.status, 0, `${JSON.stringify(answer)} was accepted`);
    assert.equal(outputs(box).old_target, undefined);
  }
});

test('current: a failed ssh fails the step', (t) => {
  const { jobs } = load();
  const box = sandbox(t);
  const result = runScript(box, script(stepById(jobs, 'deploy', 'current')), {
    ...DEPLOY_ENV,
    STUB_SSH_OUTPUT: `${OLD}\n`,
    STUB_SSH_STATUS: '255',
  });
  assert.notEqual(result.status, 0);
});

test('switch: runs the uploaded server.sh and reads nothing from its answer', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'switch'));
  const box = sandbox(t);
  const result = runScript(box, source, { ...DEPLOY_ENV, STUB_SSH_OUTPUT: 'anything\n' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(outputs(box).old_target, undefined);
  assert.deepEqual(box.args('ssh'), [
    '-F',
    '/ssh-config',
    'deploy',
    `sh 'chapelcore/test/incoming/${ID}/server.sh' switch 'test' '${ID}'`,
  ]);
  const failed = sandbox(t);
  assert.notEqual(runScript(failed, source, { ...DEPLOY_ENV, STUB_SSH_STATUS: '255' }).status, 0);
});

test('rollback: sends rollback.sh to the server with the environment and the old target', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'rollback'));
  for (const [serverEnv, target] of [
    ['test', OLD],
    ['prod', 'releases/placeholder'],
  ]) {
    const box = sandbox(t);
    const result = runScript(
      box,
      source,
      { ...DEPLOY_ENV, SERVER_ENV: serverEnv, OLD_TARGET: target },
      ROOT,
    );
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(box.args('ssh'), [
      '-F',
      '/ssh-config',
      'deploy',
      `sh -s -- '${serverEnv}' '${target}'`,
    ]);
    assert.equal(box.stdin('ssh'), readFileSync(join(ROOT, 'scripts/deploy/rollback.sh'), 'utf8'));
  }
});

test('rollback: never builds a command from a target that is not a plain release folder', (t) => {
  const { jobs } = load();
  const source = script(stepById(jobs, 'deploy', 'rollback'));
  for (const target of [
    '',
    'current',
    'releases/..',
    'releases/.x',
    "releases/a'; rm -rf ~; '",
    'releases/a b',
    'releases/a\nb',
  ]) {
    const box = sandbox(t);
    const result = runScript(box, source, { ...DEPLOY_ENV, OLD_TARGET: target }, ROOT);
    assert.notEqual(result.status, 0, `${JSON.stringify(target)} was accepted`);
    assert.equal(box.args('ssh'), null, 'ssh must not be called');
  }
});

test('ci: the test archive is packed with the site name and logo a deploy uses', (t) => {
  const { jobs } = load();
  const box = sandbox(t);
  const source = script(stepById(jobs, 'build', 'target'));
  assert.equal(runScript(box, source, { REF: 'refs/heads/main' }).status, 0);
  const { site_name: name, site_logo: logo } = outputs(box);
  const step = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')
    .split(/^ {6}- /m)
    .find((text) => text.includes('pnpm deploy:build'));
  assert.ok(step, 'no step of ci.yml runs pnpm deploy:build');
  assert.ok(step.includes(`\n          CHAPELCORE_SITE_NAME: ${name}\n`), name);
  assert.ok(step.includes(`\n          CHAPELCORE_SITE_LOGO: ${logo}\n`), logo);
});
