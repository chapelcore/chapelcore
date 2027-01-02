// prepare-api.test.mjs — e2e/stack/prepare-api.mjs must leave a running test stack alone.
// Why: it empties e2e/.stack/ and the test database that every worktree shares, so while a test
// API port is taken it has to stop before touching either.
// How it connects: `pnpm test:scripts` runs it. It runs a copy of e2e/stack/ in a temporary folder,
// with ports of its own: the copy has its own .stack/ and no Laravel app beside it, so it can't
// reach a running stack's files or any database.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const STACK_SCRIPTS = fileURLToPath(new URL('../e2e/stack/', import.meta.url));

/** The names settings.mjs gives the test API ports. */
const API_PORTS = ['api', 'apiDbDown', 'apiPrefixed'];

/** @returns {Promise<import('node:net').Server>} a server on a port that was free */
function listen() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

/**
 * A copy of the stack scripts whose API ports are free ones, with a marker file in its .stack/.
 *
 * @param {import('node:test').TestContext} t
 */
async function copyStack(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'chapelcore-stack-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(STACK_SCRIPTS, path.join(root, 'e2e/stack'), { recursive: true });

  // All three servers are open at once, so the ports differ.
  const servers = await Promise.all(API_PORTS.map(listen));
  const ports = Object.fromEntries(
    API_PORTS.map((name, index) => {
      const address = servers[index]?.address();
      assert.ok(address !== null && typeof address === 'object');
      return [name, address.port];
    }),
  );
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));

  const settings = path.join(root, 'e2e/stack/settings.mjs');
  let source = readFileSync(settings, 'utf8');
  for (const name of API_PORTS) {
    const line = new RegExp(`^  ${name}: \\d+,$`, 'm');
    assert.match(source, line);
    source = source.replace(line, `  ${name}: ${String(ports[name])},`);
  }
  writeFileSync(settings, source);

  const marker = path.join(root, 'e2e/.stack/marker');
  mkdirSync(path.dirname(marker), { recursive: true });
  writeFileSync(marker, '');
  const run = () =>
    spawnSync(process.execPath, [path.join(root, 'e2e/stack/prepare-api.mjs')], {
      encoding: 'utf8',
    });
  return { ports, marker, run };
}

for (const name of API_PORTS) {
  test(`prepare-api refuses while the ${name} port is taken`, async (t) => {
    const stack = await copyStack(t);
    const port = stack.ports[name];
    const server = createServer();
    t.after(() => server.close());
    await new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(undefined)));

    const run = stack.run();

    assert.equal(run.status, 1);
    assert.match(run.stderr, new RegExp(`already in use: ${String(port)}\\.`));
    assert.ok(existsSync(stack.marker), '.stack/ was removed');
  });
}

test('prepare-api goes on while the test API ports are free', async (t) => {
  const stack = await copyStack(t);

  const run = stack.run();

  // It gets as far as artisan, which the copy doesn't have.
  assert.doesNotMatch(run.stderr, /already in use/);
  assert.match(run.stderr, /spawnSync php ENOENT/);
  assert.ok(!existsSync(stack.marker), '.stack/ was not emptied');
});
