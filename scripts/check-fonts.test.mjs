// check-fonts.test.mjs — unit tests for scripts/check-fonts.mjs.
// Why: the fonts are third-party files we serve unmodified (docs/plans/phase-2.md §6.4). A check
// that misses a changed, unlisted or unlicensed file, or a @font-face that loads something else,
// would break that promise, so each rule is tested with a folder that breaks only that rule, and
// the real fonts and fonts.css are checked too.
// How it connects: run with Node's built-in test runner (`pnpm test:scripts`) in the CI
// `test-js` job; `pnpm check:fonts` runs the check over the real files.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFonts, checksumProblems, fontFaceProblems, parseSources } from './check-fonts.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const URL_BASE = `https://raw.githubusercontent.com/someone/font/${COMMIT}`;
const sha256 = (content) => createHash('sha256').update(content).digest('hex');

/** The files of a small fonts folder that passes, as name → content. */
const FILES = {
  'demo/Demo[opsz,wght].woff2': 'font bytes',
  'demo/OFL.txt': 'license\r\nwith CRLF line endings\r\n',
};
const row = (file, hash, url = `${URL_BASE}/${file}`) => `| \`${file}\` | \`${hash}\` | ${url} |`;
const sources = (rows) =>
  ['# Font sources', '', '| File | SHA-256 | URL |', '|---|---|---|', ...rows, ''].join('\n');
const fileRows = (files = FILES) =>
  Object.entries(files).map(([file, content]) => row(file, sha256(content)));

function write(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

/**
 * A temporary git repository holding the passing fonts folder and its SOURCES.md, removed when
 * the test ends. `edit` changes it before the check.
 */
function fixture(t, edit = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'check-fonts-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  for (const [file, content] of Object.entries(FILES)) {
    write(root, `libs/shared/fonts/${file}`, content);
  }
  write(root, 'libs/shared/fonts/SOURCES.md', sources(fileRows()));
  edit(root);
  return root;
}

/** The problems of the fixture after `edit`. */
const problemsAfter = (t, edit) => checkFonts(fixture(t, edit)).problems;

/** Exactly one problem, matching `pattern`. */
function assertOne(problems, pattern) {
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.match(problems[0], pattern);
}

// ── The files and their checksums ───────────────────────────────────────────

test('a folder that matches its SOURCES.md passes', (t) => {
  assert.deepEqual(problemsAfter(t), []);
});

test('one changed byte fails, naming the file and both checksums', (t) => {
  const problems = problemsAfter(t, (root) =>
    write(root, 'libs/shared/fonts/demo/Demo[opsz,wght].woff2', 'font byteZ'),
  );
  assertOne(problems, /demo\/Demo\[opsz,wght\]\.woff2/);
  assert.ok(problems[0].includes(sha256('font byteZ')), problems[0]);
  assert.ok(problems[0].includes(sha256('font bytes')), problems[0]);
});

test('a license converted from CRLF to LF fails', (t) => {
  const problems = problemsAfter(t, (root) =>
    write(root, 'libs/shared/fonts/demo/OFL.txt', 'license\nwith CRLF line endings\n'),
  );
  assertOne(problems, /demo\/OFL\.txt/);
});

test('a listed file that is missing fails', (t) => {
  const problems = problemsAfter(t, (root) =>
    unlinkSync(join(root, 'libs/shared/fonts/demo/Demo[opsz,wght].woff2')),
  );
  assertOne(problems, /Demo\[opsz,wght\]\.woff2.*missing/);
});

test('a symbolic link in place of a listed file fails, even with the right content', (t) => {
  const problems = problemsAfter(t, (root) => {
    const font = join(root, 'libs/shared/fonts/demo/Demo[opsz,wght].woff2');
    write(root, 'elsewhere.woff2', 'font bytes');
    unlinkSync(font);
    symlinkSync(join(root, 'elsewhere.woff2'), font);
  });
  assertOne(problems, /Demo\[opsz,wght\]\.woff2.*regular file/);
});

test('a file that SOURCES.md does not list fails, wherever it is in the fonts folder', (t) => {
  for (const extra of ['demo/Extra.woff2', 'demo/.hidden', 'demo/more/Deep.ttf', 'loose.txt']) {
    const problems = problemsAfter(t, (root) => write(root, `libs/shared/fonts/${extra}`, 'x'));
    assert.ok(
      problems.some((p) => p.includes(extra) && p.includes('not listed')),
      `${extra}: ${problems.join('\n')}`,
    );
  }
});

test('a family folder without OFL.txt fails', (t) => {
  const problems = problemsAfter(t, (root) => write(root, 'libs/shared/fonts/bare/A.ttf', 'a'));
  assert.ok(
    problems.some((p) => /bare.*OFL\.txt/.test(p)),
    problems.join('\n'),
  );
});

test('checksumProblems reports every bad file, in the order listed, not only the first', (t) => {
  const fontsDir = join(fixture(t), 'libs/shared/fonts');
  const problems = checksumProblems(fontsDir, [
    { file: 'demo/Gone.woff2', sha256: sha256('a') },
    { file: 'demo/OFL.txt', sha256: sha256('other') },
    { file: 'demo/Demo[opsz,wght].woff2', sha256: sha256('font bytes') },
  ]);
  assert.equal(problems.length, 2, problems.join('\n'));
  assert.match(problems[0], /demo\/Gone\.woff2.*missing/);
  assert.match(problems[1], /demo\/OFL\.txt: SHA-256 is/);
});

// ── SOURCES.md itself ───────────────────────────────────────────────────────

test('a missing SOURCES.md, or one that lists nothing, fails', (t) => {
  assertOne(
    problemsAfter(t, (root) => unlinkSync(join(root, 'libs/shared/fonts/SOURCES.md'))),
    /SOURCES\.md/,
  );
  const empty = problemsAfter(t, (root) => write(root, 'libs/shared/fonts/SOURCES.md', '# x\n'));
  assert.ok(
    empty.some((p) => /lists no files/.test(p)),
    empty.join('\n'),
  );
});

test('parseSources reads the file rows and skips the header and separator, with LF or CRLF', () => {
  const text = sources(fileRows());
  for (const input of [text, text.replaceAll('\n', '\r\n')]) {
    const { entries, problems } = parseSources(input);
    assert.deepEqual(problems, []);
    assert.deepEqual(
      entries.map((e) => [e.file, e.sha256]),
      Object.entries(FILES).map(([file, content]) => [file, sha256(content)]),
    );
  }
});

test('parseSources refuses a row it cannot read, rather than skipping it', () => {
  const hash = sha256('a');
  const bad = [
    `| demo/A.ttf | \`${hash}\` | ${URL_BASE}/A.ttf |`, // no backticks around the file
    row('demo/A.ttf', hash.slice(1)), // short checksum
    row('demo/A.ttf', hash.toUpperCase()), // upper-case checksum
    row('demo/A.ttf', hash, `${URL_BASE.replace('https:', 'http:')}/A.ttf`), // not https
    row('demo/A.ttf', hash, 'https://raw.githubusercontent.com/o/r/main/A.ttf'), // not pinned
    row('A.ttf', hash), // not inside a family folder
    row('demo/../A.ttf', hash), // leaves the folder
    row('demo/..', hash),
  ];
  for (const line of bad) {
    const { entries, problems } = parseSources(sources([line]));
    assert.equal(entries.length, 0, line);
    assert.equal(problems.length, 1, line);
  }
});

test('parseSources accepts a release download as a pinned URL', () => {
  const url = 'https://github.com/o/r/releases/download/4.005/A.woff2';
  assert.deepEqual(parseSources(sources([row('demo/A.woff2', sha256('a'), url)])).problems, []);
});

test("parseSources refuses a URL that names another file than the row's", () => {
  const line = row('demo/A-Italic.ttf', sha256('a'), `${URL_BASE}/A.ttf`);
  assertOne(parseSources(sources([line])).problems, /names a different file/);
  const encoded = row('demo/A[wght].ttf', sha256('a'), `${URL_BASE}/A%5Bwght%5D.ttf`);
  assert.deepEqual(parseSources(sources([encoded])).problems, []);
});

test('parseSources refuses a file listed twice', () => {
  const line = row('demo/A.ttf', sha256('a'));
  const { problems } = parseSources(sources([line, line]));
  assertOne(problems, /listed twice/);
});

// ── @font-face ──────────────────────────────────────────────────────────────

const CSS = 'libs/shared/theme/demo/fonts.css';
const LISTED = new Set(['libs/shared/fonts/demo/Demo[opsz,wght].woff2']);
const GOOD_URL = '../../fonts/demo/Demo[opsz,wght].woff2';
const face = (src) => `@font-face {\n  font-family: 'Demo';\n  src: ${src};\n}\n`;
const faceProblems = (css, file = CSS) => fontFaceProblems(css, file, LISTED);

test('a @font-face pointing at a listed file passes, however the url() is quoted', () => {
  assert.deepEqual(faceProblems(face(`url('${GOOD_URL}') format('woff2')`)), []);
  assert.deepEqual(faceProblems(face(`url("${GOOD_URL}")`)), []);
  assert.deepEqual(faceProblems(face(`url(../../fonts/demo/Demo[opsz,wght].woff2)`)), []);
});

test('a @font-face pointing anywhere else fails', () => {
  const cases = [
    `url('../../fonts/demo/Other.woff2')`,
    `url('https://fonts.gstatic.com/s/demo.woff2')`,
    `url('/fonts/demo/Demo[opsz,wght].woff2')`,
    `url('/${GOOD_URL}')`,
    `url('data:font/woff2;base64,AAAA')`,
    `local('Demo')`,
    `local('Demo'), url('${GOOD_URL}')`,
    `url('${GOOD_URL}'), url('../../fonts/demo/Other.woff2')`,
  ];
  for (const src of cases) {
    const problems = faceProblems(face(src));
    assert.ok(problems.length > 0, src);
    assert.ok(
      problems.every((p) => p.startsWith(CSS)),
      problems.join('\n'),
    );
  }
});

test('a @font-face without a url() fails; an unclosed one is still read', () => {
  assertOne(faceProblems("@font-face { font-family: 'Demo'; }"), /no url\(\)/);
  assertOne(faceProblems("@font-face { src: url('x.woff2')"), /x\.woff2/);
});

test('the rule is found commented out, in capitals and in a .vue style block', () => {
  assertOne(faceProblems(`/* ${face("url('nope.woff2')")} */`), /nope\.woff2/);
  assertOne(faceProblems(face("url('nope.woff2')").replace('@font-face', '@FONT-FACE')), /nope/);
  const vue = `<input accept="image/*">\n<style>\n${face("url('nope.woff2')")}/* x */</style>`;
  assertOne(faceProblems(vue, 'apps/admin/nuxt/app/components/X.vue'), /nope\.woff2/);
});

test("naming Google Fonts' servers fails, however the font would be loaded", () => {
  const cases = [
    "@import url('https://fonts.googleapis.com/css2?family=Lora');",
    '<link href="https://fonts.googleapis.com/css2?family=Lora" rel="stylesheet">',
    "link: [{ rel: 'preconnect', href: 'https://fonts.gstatic.com' }]",
  ];
  for (const text of cases) assertOne(faceProblems(text), /names fonts\./);
});

test('the check reads every kind of code file in apps and libs', (t) => {
  for (const file of [
    CSS,
    'apps/web/nuxt/app/assets/a.scss',
    'apps/web/nuxt/public/a.html',
    'apps/web/nuxt/public/a.svg',
    'apps/web/nuxt/nuxt.config.ts',
    'apps/web/nuxt/public/a.js',
    'libs/ts/vue/ui/src/a.mjs',
    'libs/ts/vue/ui/src/A.vue',
  ]) {
    const problems = problemsAfter(t, (root) => write(root, file, face("url('nope.woff2')")));
    assertOne(problems, /nope\.woff2/);
  }
});

test('the check skips ignored files and files deleted but still tracked', (t) => {
  const problems = problemsAfter(t, (root) => {
    write(root, '.gitignore', '.output/\n');
    write(root, 'apps/web/nuxt/.output/built.css', face("url('nope.woff2')"));
    write(root, 'apps/web/nuxt/gone.css', face("url('nope.woff2')"));
    execFileSync('git', ['add', 'apps/web/nuxt/gone.css'], { cwd: root });
    unlinkSync(join(root, 'apps/web/nuxt/gone.css'));
  });
  assert.deepEqual(problems, []);
});

test('a license file is not a font a rule may load', (t) => {
  const problems = problemsAfter(t, (root) =>
    write(root, CSS, face("url('../../fonts/demo/OFL.txt')")),
  );
  assertOne(problems, /OFL\.txt/);
});

// ── The real fonts ──────────────────────────────────────────────────────────

test('the real fonts folder and every @font-face pass, with the four families listed', () => {
  const { problems, files } = checkFonts(ROOT);
  assert.deepEqual(problems, []);
  assert.deepEqual(files.toSorted(), [
    'atkinson-hyperlegible-next/AtkinsonHyperlegibleNext[wght].woff2',
    'atkinson-hyperlegible-next/OFL.txt',
    'cinzel/Cinzel[wght].ttf',
    'cinzel/OFL.txt',
    'dm-sans/DMSans-Italic[opsz,wght].woff2',
    'dm-sans/DMSans[opsz,wght].woff2',
    'dm-sans/OFL.txt',
    'lora/Lora-Italic[wght].woff2',
    'lora/Lora[wght].woff2',
    'lora/OFL.txt',
  ]);
});

test("Libby's fonts.css declares the theme's families with their styles and weight ranges", () => {
  const css = readFileSync(join(ROOT, 'libs/shared/theme/libby/fonts.css'), 'utf8');
  const get = (block, property) => new RegExp(`${property}:\\s*([^;]+);`).exec(block)?.[1];
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, block]) =>
    [
      /url\('\.\.\/\.\.\/fonts\/([^']+)'\) format\('(\w+)'\)/.exec(block)?.slice(1).join(' '),
      get(block, 'font-family'),
      get(block, 'font-style'),
      get(block, 'font-weight'),
      get(block, 'font-display'),
    ].join(' '),
  );
  assert.deepEqual(faces, [
    "cinzel/Cinzel[wght].ttf truetype 'Cinzel' normal 400 900 swap",
    "lora/Lora[wght].woff2 woff2 'Lora' normal 400 700 swap",
    "lora/Lora-Italic[wght].woff2 woff2 'Lora' italic 400 700 swap",
    "dm-sans/DMSans[opsz,wght].woff2 woff2 'DM Sans' normal 100 1000 swap",
    "dm-sans/DMSans-Italic[opsz,wght].woff2 woff2 'DM Sans' italic 100 1000 swap",
  ]);
  const tokens = JSON.parse(
    readFileSync(join(ROOT, 'libs/shared/theme/libby/tokens.json'), 'utf8'),
  );
  assert.deepEqual(
    Object.values(tokens.font).map((stack) => stack.split(',')[0]),
    ["'Cinzel'", "'Lora'", "'DM Sans'"],
  );
});

test('the theme package exports fonts.css', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'libs/shared/theme/package.json'), 'utf8'));
  assert.equal(pkg.exports['./libby/fonts.css'], './libby/fonts.css');
});

// ── The command ─────────────────────────────────────────────────────────────

/** Copies the script into the fixture, so it checks that repository, and runs it. */
function run(root, ...path) {
  mkdirSync(join(root, 'scripts'), { recursive: true });
  copyFileSync(join(ROOT, 'scripts/check-fonts.mjs'), join(root, 'scripts/check-fonts.mjs'));
  return spawnSync(process.execPath, [join(root, ...path)], { encoding: 'utf8' });
}

test('the command exits 0 when everything matches and 1, listing each problem, when not', (t) => {
  const good = run(fixture(t), 'scripts/check-fonts.mjs');
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /2 files/);

  const root = fixture(t, (r) => write(r, 'libs/shared/fonts/demo/OFL.txt', 'changed'));
  const bad = run(root, 'scripts/check-fonts.mjs');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /demo\/OFL\.txt/);
});

test('the command still runs when started through a symbolic link', (t) => {
  const root = fixture(t);
  symlinkSync(join(root, 'scripts'), join(root, 'linked'));
  const result = run(root, 'linked/check-fonts.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2 files/);
});
