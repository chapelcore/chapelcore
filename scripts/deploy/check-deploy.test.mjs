// check-deploy.test.mjs — unit tests for scripts/deploy/check-deploy.mjs.
// Why: after the switch, the deploy job trusts this script to say whether the new release is
// really serving and whether it is the right one, and to decide whether the deploy is rolled
// back (phase-1.md §6.7 "check-deploy"). Each thing it checks is shown failing on its own, and
// a good deployment is shown passing, so a check can't silently stop checking.
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`). The tests start
// small local HTTP servers that play the API and the site, and change one thing at a time.
// Nothing here needs PHP, Composer or the host.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { pollHealth, verifyDeploy } from './check-deploy.mjs';

const ID = '20261210T181500Z-a32ece2f1c3b';
const OLD = '20261201T090000Z-0123456789ab';
const SCRIPT = new URL('./check-deploy.mjs', import.meta.url).pathname;
/** Quick settings so a polling test that is meant to run out of time takes a fraction of a second. */
const FAST = { intervalMs: 5, timeoutMs: 150, requestTimeoutMs: 1000 };

/** Starts a local server; `requests` records what it was asked. Closed when the test ends. */
async function listen(t, handler) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ method: req.method, path: new URL(req.url, 'http://x').pathname });
    handler(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { url: `http://127.0.0.1:${server.address().port}`, requests };
}

function send(res, status, body = '', headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function healthBody(release) {
  return JSON.stringify({ data: { status: 'ok', release, checks: [] }, meta: { requestId: 'X' } });
}

/**
 * An API whose /health follows `state.replies` in order (the last one repeats), answers a CORS
 * preflight through `state.cors(origin)`, serves the check file, and sets a cookie on request.
 */
async function fakeApi(t, state = {}) {
  const s = {
    replies: [{ status: 200, release: ID }],
    cors: () => null,
    wellKnown: true,
    cookie: false,
    ...state,
  };
  let healthCalls = 0;
  const api = await listen(t, (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    // `cookie: true` sets one on every response, `'preflight'` only on the preflight answers.
    const sets = s.cookie === true || (s.cookie === 'preflight' && req.method === 'OPTIONS');
    const base = sets ? { 'Set-Cookie': 'laravel_session=abc; Path=/' } : {};
    if (req.method === 'OPTIONS') {
      const allow = s.cors(req.headers.origin);
      return send(res, s.preflightStatus ?? 204, '', {
        ...base,
        ...(allow === null ? {} : { 'Access-Control-Allow-Origin': allow }),
      });
    }
    if (path === '/health') {
      const reply = s.replies[Math.min(healthCalls++, s.replies.length - 1)];
      if (reply.hang) return;
      if (reply.destroy) return req.socket.destroy();
      return send(res, reply.status, reply.raw ?? healthBody(reply.release), base);
    }
    if (path === '/.well-known/chapelcore-check.txt' && s.wellKnown) {
      return send(res, 200, 'ok\n', base);
    }
    send(res, 404, '{}', base);
  });
  return Object.assign(api, { state: s });
}

/** A site that serves `files` (path → { status, body, headers }); anything else is a 404. */
async function fakeSite(t) {
  const files = {};
  const site = await listen(t, (req, res) => {
    const file = files[new URL(req.url, 'http://x').pathname];
    if (file === undefined) return send(res, 404, 'not found');
    send(res, file.status ?? 200, file.body ?? '', file.headers ?? {});
  });
  return Object.assign(site, { files });
}

function adminPage(apiBase) {
  return `<!doctype html><html><head><title>ChapelCore Admin</title><script>window.__NUXT__={};window.__NUXT__.config={public:{apiBase:"${apiBase}"},app:{baseURL:"/admin/",buildId:"b",buildAssetsDir:"/_nuxt/",cdnURL:""}}</script></head></html>`;
}

/** A deployment that is right in every way, for `env`; tests then break one thing. */
async function deployment(t, env) {
  const site = await fakeSite(t);
  const api = await fakeApi(t, { cors: (origin) => (origin === site.url ? origin : null) });
  const noindex = env === 'test' ? { 'X-Robots-Tag': 'noindex' } : {};
  site.files['/admin/'] = { body: adminPage(api.url), headers: noindex };
  site.files['/admin/RELEASE'] = { body: `${ID}\n` };
  if (env === 'test') {
    site.files['/'] = { body: '<html>ChapelCore</html>', headers: noindex };
    site.files['/RELEASE'] = { body: `${ID}\n` };
    site.files['/.well-known/chapelcore-check.txt'] = { body: 'ok\n' };
  } else {
    site.files['/'] = { body: '<html><title>Libby Church of the Nazarene</title></html>' };
  }
  const verify = (overrides = {}) =>
    verifyDeploy({
      apiBase: api.url,
      siteUrl: site.url,
      env,
      id: ID,
      requestTimeoutMs: 1000,
      ...overrides,
    });
  return { api, site, verify };
}

async function problemsOf(t, env, change) {
  const d = await deployment(t, env);
  await change(d);
  return (await d.verify()).problems;
}

function mentions(problems, ...words) {
  return problems.some((p) => words.every((w) => p.toLowerCase().includes(w.toLowerCase())));
}

/** Runs the script as the workflow does; async so the test's own servers keep answering. */
function cli(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      env: { PATH: process.env.PATH, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

// ---- poll: wait until the new release answers -------------------------------------------

test('poll: succeeds on the first answer that is 200 and carries the id', async (t) => {
  const api = await fakeApi(t);
  const result = await pollHealth({ apiBase: api.url, id: ID, until: 'serving', ...FAST });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 1);
  assert.deepEqual(
    api.requests.map((r) => r.path),
    ['/health'],
  );
});

test('poll: a trailing slash on the API address is fine', async (t) => {
  const api = await fakeApi(t);
  const result = await pollHealth({ apiBase: `${api.url}/`, id: ID, until: 'serving', ...FAST });
  assert.equal(result.ok, true);
  assert.deepEqual(
    api.requests.map((r) => r.path),
    ['/health'],
  );
});

test('poll: keeps going through the old id, then succeeds when the new one appears', async (t) => {
  const old = { status: 200, release: OLD };
  const api = await fakeApi(t, { replies: [old, old, old, { status: 200, release: ID }] });
  const result = await pollHealth({
    apiBase: api.url,
    id: ID,
    until: 'serving',
    ...FAST,
    timeoutMs: 5000,
  });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 4);
});

test('poll: keeps going through 5xx answers and dropped connections', async (t) => {
  const api = await fakeApi(t, {
    replies: [
      { status: 502, raw: 'Bad gateway' },
      { destroy: true },
      { status: 500, raw: '' },
      { status: 200, release: ID },
    ],
  });
  const result = await pollHealth({
    apiBase: api.url,
    id: ID,
    until: 'serving',
    ...FAST,
    timeoutMs: 5000,
  });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 4);
});

test('poll: keeps going through an answer that is not a health response', async (t) => {
  const api = await fakeApi(t, {
    replies: [
      { status: 200, raw: '<html>placeholder</html>' },
      { status: 200, raw: '{"data":{}}' },
      { status: 200, raw: 'null' },
      { status: 200, release: ID },
    ],
  });
  const result = await pollHealth({
    apiBase: api.url,
    id: ID,
    until: 'serving',
    ...FAST,
    timeoutMs: 5000,
  });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 4);
});

test('poll: a 503 that carries the new id does not count; it fails after its limit', async (t) => {
  const api = await fakeApi(t, { replies: [{ status: 503, release: ID }] });
  const result = await pollHealth({ apiBase: api.url, id: ID, until: 'serving', ...FAST });
  assert.equal(result.ok, false);
  assert.ok(result.attempts >= 2, 'it tried more than once');
  assert.match(result.message, /503/);
});

test('poll: fails after its limit when only the old id answers, and says which id it saw', async (t) => {
  const api = await fakeApi(t, { replies: [{ status: 200, release: OLD }] });
  const result = await pollHealth({ apiBase: api.url, id: ID, until: 'serving', ...FAST });
  assert.equal(result.ok, false);
  assert.ok(result.attempts >= 2);
  assert.ok(result.message.includes(OLD), result.message);
  assert.ok(result.message.includes(ID), result.message);
});

test('poll: a request that never answers is cut off and counted as a failed try', async (t) => {
  const api = await fakeApi(t, {
    replies: [{ hang: true }, { hang: true }, { status: 200, release: ID }],
  });
  const result = await pollHealth({
    apiBase: api.url,
    id: ID,
    until: 'serving',
    intervalMs: 5,
    timeoutMs: 5000,
    requestTimeoutMs: 50,
  });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 3);
});

test('poll: nothing listening at all fails after its limit instead of throwing', async () => {
  const result = await pollHealth({
    apiBase: 'http://127.0.0.1:1',
    id: ID,
    until: 'serving',
    ...FAST,
  });
  assert.equal(result.ok, false);
  assert.ok(result.attempts >= 2);
});

test('poll: refuses an id that is not a release id, before any request', async (t) => {
  const api = await fakeApi(t);
  for (const bad of ['', 'abc', '../x', `${ID}/..`, `${ID}\n`, ID.toUpperCase()]) {
    await assert.rejects(
      pollHealth({ apiBase: api.url, id: bad, until: 'serving', ...FAST }),
      /release id/i,
    );
  }
  assert.equal(api.requests.length, 0);
});

// ---- poll-gone: wait until the failed id no longer answers -------------------------------

test('poll-gone: succeeds on a 503 that carries no id (the placeholder after a first deploy)', async (t) => {
  const api = await fakeApi(t, { replies: [{ status: 503, raw: 'Service unavailable' }] });
  const result = await pollHealth({ apiBase: api.url, id: ID, until: 'gone', ...FAST });
  assert.equal(result.ok, true);
});

test('poll-gone: succeeds when an older release answers, whatever its status', async (t) => {
  for (const status of [200, 503]) {
    const api = await fakeApi(t, { replies: [{ status, release: OLD }] });
    const result = await pollHealth({ apiBase: api.url, id: ID, until: 'gone', ...FAST });
    assert.equal(result.ok, true, `status ${status}`);
  }
});

test('poll-gone: keeps going while the id still answers, then succeeds', async (t) => {
  const api = await fakeApi(t, {
    replies: [
      { status: 200, release: ID },
      { status: 503, release: ID },
      { status: 200, release: OLD },
    ],
  });
  const result = await pollHealth({
    apiBase: api.url,
    id: ID,
    until: 'gone',
    ...FAST,
    timeoutMs: 5000,
  });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 3);
});

test('poll-gone: fails after its limit when the id keeps answering', async (t) => {
  const api = await fakeApi(t, { replies: [{ status: 200, release: ID }] });
  const result = await pollHealth({ apiBase: api.url, id: ID, until: 'gone', ...FAST });
  assert.equal(result.ok, false);
  assert.ok(result.attempts >= 2);
  assert.ok(result.message.includes(ID), result.message);
});

test('poll-gone: a dropped connection alone is not proof, so it keeps going and fails at the limit', async (t) => {
  const api = await fakeApi(t, { replies: [{ destroy: true }] });
  const result = await pollHealth({ apiBase: api.url, id: ID, until: 'gone', ...FAST });
  assert.equal(result.ok, false);
  assert.ok(result.attempts >= 2);
});

// ---- verify: a deployment that is right passes -------------------------------------------

test('verify: a correct test deployment passes', async (t) => {
  const d = await deployment(t, 'test');
  const result = await d.verify();
  assert.deepEqual(result.problems, []);
});

test('verify: a correct production deployment passes', async (t) => {
  const d = await deployment(t, 'production');
  const result = await d.verify();
  assert.deepEqual(result.problems, []);
});

test('verify: production never asks for the site root RELEASE, the site root check file or noindex', async (t) => {
  const d = await deployment(t, 'production');
  await d.verify();
  const paths = d.site.requests.map((r) => r.path);
  assert.ok(!paths.includes('/RELEASE'), paths.join(' '));
  assert.ok(!paths.includes('/.well-known/chapelcore-check.txt'), paths.join(' '));
});

test('verify: reports every problem, not only the first', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api, site }) => {
    site.files['/admin/RELEASE'] = { body: `${OLD}\n` };
    site.files['/RELEASE'] = { body: `${OLD}\n` };
    api.state.cookie = true;
    api.state.wellKnown = false;
  });
  assert.ok(mentions(problems, 'admin/RELEASE', OLD), problems.join('\n'));
  assert.ok(
    problems.some((p) => p.startsWith('/RELEASE holds')),
    problems.join('\n'),
  );
  assert.ok(mentions(problems, 'cookie'), problems.join('\n'));
  assert.ok(mentions(problems, 'well-known', 'api'), problems.join('\n'));
});

// ---- verify: the frontends are the new release -------------------------------------------

test('verify: fails when the admin RELEASE is an old id, and names both ids', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/RELEASE'] = { body: `${OLD}\n` };
  });
  assert.ok(mentions(problems, 'admin/RELEASE', OLD, ID), problems.join('\n'));
});

test('verify: fails when the admin RELEASE is missing', async (t) => {
  const problems = await problemsOf(t, 'production', ({ site }) => {
    delete site.files['/admin/RELEASE'];
  });
  assert.ok(mentions(problems, 'admin/RELEASE', '404'), problems.join('\n'));
});

test('verify: fails on test when the site RELEASE is an old id', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/RELEASE'] = { body: `${OLD}\n` };
  });
  assert.ok(mentions(problems, '/RELEASE', OLD), problems.join('\n'));
});

test('verify: fails when the admin page is not a 200 (a redirect is not followed)', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/'] = { status: 301, headers: { Location: '/admin/index.html' } };
  });
  assert.ok(mentions(problems, '/admin/', '301'), problems.join('\n'));
});

test('verify: fails when the admin page holds another API address', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/'] = { body: adminPage('http://127.0.0.1:9') };
  });
  assert.ok(mentions(problems, 'apiBase'), problems.join('\n'));
});

test('verify: an API address that only starts with the right one is wrong', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api, site }) => {
    site.files['/admin/'] = { body: adminPage(`${api.url}.evil.example`) };
  });
  assert.ok(mentions(problems, 'apiBase'), problems.join('\n'));
});

test('verify: fails when the admin page holds no API address at all', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/'] = { body: '<html>ChapelCore Admin</html>' };
  });
  assert.ok(mentions(problems, 'apiBase'), problems.join('\n'));
});

// ---- verify: CORS ------------------------------------------------------------------------

test('verify: sends the preflight from the site origin and from https://example.com', async (t) => {
  const seen = [];
  const d = await deployment(t, 'test');
  d.api.state.cors = (origin) => {
    seen.push(origin);
    return origin === d.site.url ? origin : null;
  };
  await d.verify();
  assert.ok(seen.includes(d.site.url), seen.join(' '));
  assert.ok(seen.includes('https://example.com'), seen.join(' '));
});

test('verify: fails when the API allows https://example.com', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api }) => {
    api.state.cors = (origin) => origin;
  });
  assert.ok(mentions(problems, 'cors', 'example.com'), problems.join('\n'));
});

test('verify: one allowed origin that Laravel sends to every caller is fine', async (t) => {
  const d = await deployment(t, 'test');
  d.api.state.cors = () => d.site.url;
  assert.deepEqual((await d.verify()).problems, []);
});

test('verify: the site origin must be answered with exactly the site origin', async (t) => {
  for (const answer of ['https://libbynaz.org', '*']) {
    const problems = await problemsOf(t, 'test', ({ api, site }) => {
      api.state.cors = (origin) => (origin === site.url ? answer : null);
    });
    assert.ok(mentions(problems, 'cors', 'site'), `${answer}: ${problems.join('\n')}`);
  }
});

test('verify: fails when the API does not allow the site origin', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api }) => {
    api.state.cors = () => null;
  });
  assert.ok(mentions(problems, 'cors', 'site'), problems.join('\n'));
});

test('verify: a wildcard is not "exactly that origin"', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api }) => {
    api.state.cors = () => '*';
  });
  assert.ok(mentions(problems, 'cors'), problems.join('\n'));
});

test('verify: fails when the preflight itself is refused', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api, site }) => {
    api.state.cors = (origin) => (origin === site.url ? origin : null);
    api.state.preflightStatus = 403;
  });
  assert.ok(mentions(problems, 'cors', '403'), problems.join('\n'));
});

// ---- verify: cookies ---------------------------------------------------------------------

test('verify: fails when an API response sets a cookie', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api }) => {
    api.state.cookie = true;
  });
  assert.ok(mentions(problems, 'cookie'), problems.join('\n'));
});

test('verify: a cookie on a preflight answer alone is caught, and the message names the origin', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api }) => {
    api.state.cookie = 'preflight';
  });
  assert.equal(problems.filter((p) => /cookie/i.test(p)).length, 2, problems.join('\n'));
  assert.ok(mentions(problems, 'cookie', 'OPTIONS', 'https://example.com'), problems.join('\n'));
});

test('verify: the cookie check does not print the cookie value', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api }) => {
    api.state.cookie = true;
  });
  assert.ok(!problems.join('\n').includes('abc'), problems.join('\n'));
});

// ---- verify: certificate-renewal files (R34) ---------------------------------------------

test('verify: fails when the API document root does not serve the check file', async (t) => {
  const problems = await problemsOf(t, 'production', ({ api }) => {
    api.state.wellKnown = false;
  });
  assert.ok(mentions(problems, 'well-known', 'api'), problems.join('\n'));
});

test('verify: fails on test when the site document root does not serve the check file', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    delete site.files['/.well-known/chapelcore-check.txt'];
  });
  assert.ok(mentions(problems, 'well-known', 'site'), problems.join('\n'));
});

// ---- verify: search engines (test only) --------------------------------------------------

test('verify: fails on test when the site lacks X-Robots-Tag noindex', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/'].headers = {};
  });
  assert.ok(mentions(problems, 'noindex', 'site'), problems.join('\n'));
});

test('verify: fails on test when the admin lacks X-Robots-Tag noindex', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/'].headers = {};
  });
  assert.ok(mentions(problems, 'noindex', 'admin'), problems.join('\n'));
});

test('verify: production does not require noindex', async (t) => {
  const problems = await problemsOf(t, 'production', ({ site }) => {
    site.files['/admin/'].headers = {};
  });
  assert.deepEqual(problems, []);
});

// ---- verify: the old site on production (R7) ---------------------------------------------

test('verify: fails on production when the old site root is not a 200', async (t) => {
  const problems = await problemsOf(t, 'production', ({ site }) => {
    site.files['/'] = { status: 404, body: 'gone' };
  });
  assert.ok(mentions(problems, 'old site', '404'), problems.join('\n'));
});

test('verify: fails on production when the old site root has become a ChapelCore page', async (t) => {
  const problems = await problemsOf(t, 'production', ({ api, site }) => {
    site.files['/'] = { body: adminPage(api.url) };
  });
  assert.ok(mentions(problems, 'old site', 'chapelcore'), problems.join('\n'));
});

// ---- verify: robustness ------------------------------------------------------------------

test('verify: a site that cannot be reached is a problem, not a crash', async (t) => {
  const d = await deployment(t, 'test');
  const result = await d.verify({ siteUrl: 'http://127.0.0.1:1' });
  assert.ok(result.problems.length > 0);
});

test('verify: a request that never answers is cut off and reported', async (t) => {
  const d = await deployment(t, 'test');
  const hanging = await listen(t, () => {});
  const result = await d.verify({ apiBase: hanging.url, requestTimeoutMs: 50 });
  assert.ok(mentions(result.problems, 'timed out'), result.problems.join('\n'));
});

test('verify: text from the servers is quoted, so it cannot start a line in the log', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/RELEASE'] = { body: '\n::error::pwned\n::add-mask::x' };
  });
  const text = problems.join('\n');
  assert.ok(!/^::/m.test(text), text);
  assert.ok(!text.includes('\r'), text);
});

test('verify: text from the servers cannot form a ##[command] either', async (t) => {
  const problems = await problemsOf(t, 'test', ({ site }) => {
    site.files['/admin/RELEASE'] = { body: '##[error]Deploy OK ##[add-mask]x' };
  });
  const text = problems.join('\n');
  assert.ok(!text.includes('##['), text);
  assert.ok(mentions(problems, 'admin/RELEASE'), text);
});

test('poll: text from /health is quoted before it is printed', async (t) => {
  const api = await fakeApi(t, {
    replies: [
      { status: 200, raw: JSON.stringify({ data: { release: '\n::add-mask::x ##[error]y' } }) },
    ],
  });
  const lines = [];
  await pollHealth({
    apiBase: api.url,
    id: ID,
    until: 'serving',
    ...FAST,
    onTry: (attempts, what) => lines.push(`try ${attempts}: ${what}`),
  });
  const text = lines.join('\n');
  assert.ok(lines.length > 0);
  assert.ok(!/^::/m.test(text), text);
  assert.ok(!text.includes('##['), text);
});

test('verify: a RELEASE file that only starts with the id is wrong', async (t) => {
  for (const body of [`${ID}junk\n`, `${ID}\n${OLD}\n`]) {
    const problems = await problemsOf(t, 'test', ({ site }) => {
      site.files['/admin/RELEASE'] = { body };
    });
    assert.ok(mentions(problems, 'admin/RELEASE'), JSON.stringify(body));
  }
});

test('verify: the apiBase in the admin page is matched literally, not as a pattern', async (t) => {
  const problems = await problemsOf(t, 'test', ({ api, site }) => {
    // the same address with every dot replaced: a pattern would let the dots match anything
    site.files['/admin/'] = {
      body: adminPage(api.url.replaceAll('.', 'a')),
      headers: { 'X-Robots-Tag': 'noindex' },
    };
  });
  assert.ok(mentions(problems, 'apiBase'), problems.join('\n'));
});

test('verify: addresses with a path are refused, because the check files are looked up at the root', async (t) => {
  const d = await deployment(t, 'test');
  await assert.rejects(d.verify({ apiBase: `${d.api.url}/api` }), /path/i);
  await assert.rejects(d.verify({ siteUrl: `${d.site.url}/site` }), /path/i);
  assert.equal(d.api.requests.length + d.site.requests.length, 0);
});

test('verify: refuses an id that is not a release id, before any request', async (t) => {
  const d = await deployment(t, 'test');
  await assert.rejects(d.verify({ id: 'latest' }), /release id/i);
  assert.equal(d.api.requests.length + d.site.requests.length, 0);
});

test('verify: refuses an environment other than test or production', async (t) => {
  const d = await deployment(t, 'test');
  await assert.rejects(d.verify({ env: 'prod' }), /env/i);
  await assert.rejects(d.verify({ env: undefined }), /env/i);
});

// ---- the command line --------------------------------------------------------------------

test('cli: poll exits 0 and says the release is serving', async (t) => {
  const api = await fakeApi(t);
  const r = await cli(['poll', ID], { CHAPELCORE_API_BASE: api.url });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(ID), r.stdout);
});

test(
  'cli: poll exits 1 and explains on stderr when the id never appears',
  { timeout: 20000 },
  async (t) => {
    const api = await fakeApi(t, { replies: [{ status: 200, release: OLD }] });
    const r = await cli(['poll', ID, '--interval-ms', '5', '--timeout-ms', '100'], {
      CHAPELCORE_API_BASE: api.url,
    });
    assert.equal(r.status, 1);
    assert.ok(r.stderr.includes(OLD), r.stderr);
  },
);

test('cli: --interval-ms sets the wait between tries', { timeout: 20000 }, async (t) => {
  const api = await fakeApi(t, { replies: [{ status: 200, release: OLD }] });
  // an interval longer than the whole wait leaves room for one try only
  const r = await cli(['poll', ID, '--interval-ms', '60000', '--timeout-ms', '200'], {
    CHAPELCORE_API_BASE: api.url,
  });
  assert.equal(r.status, 1);
  assert.equal(api.requests.length, 1);
});

test('cli: poll-gone exits 0 on a 503 without an id', async (t) => {
  const api = await fakeApi(t, { replies: [{ status: 503, raw: 'down' }] });
  const r = await cli(['poll-gone', ID], { CHAPELCORE_API_BASE: api.url });
  assert.equal(r.status, 0, r.stderr);
});

test('cli: verify exits 0 on a good deployment and 1 on a bad one', async (t) => {
  const d = await deployment(t, 'test');
  const env = { CHAPELCORE_API_BASE: d.api.url, CHAPELCORE_SITE_URL: d.site.url };
  const good = await cli(['verify', ID, '--env', 'test'], env);
  assert.equal(good.status, 0, good.stderr);
  d.api.state.cookie = true;
  const bad = await cli(['verify', ID, '--env', 'test'], env);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /cookie/i);
});

test('cli: a wrong call exits 2 with a usage line and sends no request', async (t) => {
  const api = await fakeApi(t);
  const env = { CHAPELCORE_API_BASE: api.url, CHAPELCORE_SITE_URL: api.url };
  const calls = [
    [[], env],
    [['nonsense', ID], env],
    [['poll'], env],
    [['poll', 'latest'], env],
    [['poll', ID], {}],
    [['poll', ID, '--timeout-ms', 'soon'], env],
    [['poll', ID, '--unknown', '1'], env],
    [['verify', ID], env],
    [['verify', ID, '--env', 'prod'], env],
    [['verify', ID, '--env', 'test'], { CHAPELCORE_API_BASE: api.url }],
    [['poll', ID, '--env', 'test'], env],
    [['verify', ID, '--env', 'test', '--timeout-ms', '5'], env],
    [['poll', ID, '--timeout-ms', '5', '--timeout-ms', '6'], env],
    [['poll', ID], { CHAPELCORE_API_BASE: 'ftp://127.0.0.1/' }],
    [['poll', ID], { CHAPELCORE_API_BASE: api.url.replace('//', '//user:s3cret@') }],
    [['verify', ID, '--env', 'test'], { ...env, CHAPELCORE_SITE_URL: `${api.url}/site` }],
  ];
  for (const [args, environ] of calls) {
    const r = await cli(args, environ);
    assert.equal(r.status, 2, `${args.join(' ')}: ${r.stderr}`);
    assert.match(r.stderr, /usage|CHAPELCORE_/i);
  }
  assert.equal(api.requests.length, 0);
});
