// check-fonts.mjs — fails the build if a font file differs from its recorded source, or a
// @font-face loads anything else.
// Why: the fonts are third-party files that we serve ourselves, exactly as published: no
// subsetting, renaming or converting, which their licenses' Reserved Font Names depend on
// (docs/plans/phase-2.md §6.4). libs/shared/fonts/SOURCES.md records each file's source and
// SHA-256; this check holds the folder and the stylesheets to that list.
// How it connects: run as `pnpm check:fonts` and in the CI `contrast` job. Every file in
// libs/shared/fonts/ except SOURCES.md must be listed there and match, and every family folder
// must hold its OFL.txt. In the code under apps/ and libs/ (.css, .scss, .vue, .html, .svg, .ts,
// .js, .mjs), every @font-face must load listed font files by relative url(), commented-out rules
// included, and nothing may name Google Fonts' servers. Node built-ins and git only, so it needs
// no install. Tested by check-fonts.test.mjs.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const FONTS = 'libs/shared/fonts';
const SOURCES = 'SOURCES.md';

// ── SOURCES.md ──────────────────────────────────────────────────────────────

// | `family/File.ext` | `<sha256>` | <url> |
const ROW = /^\|\s*`([^`]+)`\s*\|\s*`([0-9a-f]{64})`\s*\|\s*(https:\/\/\S+)\s*\|\s*$/;
const HEADER_OR_SEPARATOR = /^\|(\s*File\s*\||[\s:|-]+$)/;
const FAMILY_FILE = /^[a-z0-9-]+\/(?!\.\.?$)[^/\\]+$/;
// A URL that can't change what it serves: it names a full commit, or a release's asset.
const PINNED_URL = /\/[0-9a-f]{40}\/|\/releases\/download\/[^/]+\//;

/** Does the URL end in the file's own name (percent-encoded or not)? */
function namesFile(url, file) {
  return [url.split('/').at(-1), safeDecode(url.split('/').at(-1))].includes(posix.basename(file));
}

function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * The files SOURCES.md lists, as { file, sha256, url }, and the problems with its table. Every
 * table row must be readable, so a typing mistake can't quietly drop a file from the check.
 */
export function parseSources(text) {
  const entries = [];
  const problems = [];
  const seen = new Set();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.startsWith('|') || HEADER_OR_SEPARATOR.test(line)) continue;
    const at = `${FONTS}/${SOURCES}:${index + 1}`;
    const found = ROW.exec(line);
    if (!found || !FAMILY_FILE.test(found[1]) || !PINNED_URL.test(found[3])) {
      problems.push(
        `${at}: write the row as | \`family/file\` | \`sha256\` | url |, with a lower-case ` +
          'SHA-256 and an https URL that names a full commit or a release',
      );
      continue;
    }
    const [, file, sha256, url] = found;
    if (!namesFile(url, file)) problems.push(`${at}: the URL of ${file} names a different file`);
    else if (seen.has(file)) problems.push(`${at}: ${file} is listed twice`);
    else entries.push({ file, sha256, url });
    seen.add(file);
  }
  return { entries, problems };
}

// ── The files ───────────────────────────────────────────────────────────────

/** Is this a file itself (not a folder, a link or nothing)? */
const isFile = (path) => lstatSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/**
 * Compares each listed file's bytes with its SHA-256 from SOURCES.md. Returns one problem for
 * each file that is missing, isn't a regular file, or differs.
 */
export function checksumProblems(fontsDir, entries) {
  const problems = [];
  for (const { file, sha256 } of entries) {
    const path = join(fontsDir, file);
    if (!isFile(path)) {
      problems.push(`${FONTS}/${file}: listed in ${SOURCES}, but missing or not a regular file`);
      continue;
    }
    const actual = createHash('sha256').update(readFileSync(path)).digest('hex');
    if (actual !== sha256) {
      problems.push(`${FONTS}/${file}: SHA-256 is ${actual}, but ${SOURCES} lists ${sha256}`);
    }
  }
  return problems;
}

/** Files that SOURCES.md doesn't list, and family folders without their license. */
function folderProblems(fontsDir, listed) {
  const problems = [];
  for (const entry of readdirSync(fontsDir, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = relative(fontsDir, join(entry.parentPath, entry.name)).split(sep).join('/');
    if (file !== SOURCES && !listed.has(file)) {
      problems.push(`${FONTS}/${file}: not listed in ${SOURCES}; list it or remove it`);
    }
  }
  for (const entry of readdirSync(fontsDir, { withFileTypes: true })) {
    if (entry.isDirectory() && !isFile(join(fontsDir, entry.name, 'OFL.txt'))) {
      problems.push(`${FONTS}/${entry.name}: no OFL.txt; every family ships its license`);
    }
  }
  return problems;
}

// ── @font-face and Google Fonts ──────────────────────────────────────────────────────────────

/**
 * The problems with the @font-face rules in one file. `file` is its path from the repository
 * root and `listed` the paths, from the root, that a rule may load. Comments are not skipped:
 * telling them apart from strings across these file types isn't reliable, and a skipped rule
 * would pass unseen.
 */
export function fontFaceProblems(text, file, listed) {
  const problems = [];
  for (const [host] of text.matchAll(/fonts\.(googleapis|gstatic)\.com/gi)) {
    problems.push(`${file}: names ${host}; fonts are served from our own server, not Google's`);
  }
  for (const [, block] of text.matchAll(/@font-face\s*\{([^}]*)/gi)) {
    let urls = 0;
    const sources = block.matchAll(/\b(url|local)\(\s*(?:'([^']*)'|"([^"]*)"|([^)]*?))\s*\)/gi);
    for (const [, kind, single, double, bare] of sources) {
      const target = single ?? double ?? bare;
      if (kind.toLowerCase() === 'local') {
        problems.push(
          `${file}: @font-face uses local("${target}"), a font from the visitor's machine; ` +
            `load a file listed in ${FONTS}/${SOURCES}`,
        );
        continue;
      }
      urls += 1;
      const isRelative = !/^([a-z][a-z0-9+.-]*:|\/)/i.test(target);
      if (!isRelative || !listed.has(posix.join(posix.dirname(file), target))) {
        problems.push(
          `${file}: @font-face loads "${target}", which is not a relative path to a file ` +
            `listed in ${FONTS}/${SOURCES}`,
        );
      }
    }
    if (urls === 0 && !/\blocal\(/i.test(block)) {
      problems.push(`${file}: @font-face has no url()`);
    }
  }
  return problems;
}

/** The code under apps/ and libs/ that can load a font, files not yet added included. */
function styleFiles(root) {
  return execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'apps', 'libs'],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\0')
    .filter(
      (file) =>
        /\.(css|scss|vue|html|svg|ts|js|mjs)$/.test(file) &&
        statSync(join(root, file), { throwIfNoEntry: false })?.isFile(),
    );
}

// ── The whole check ─────────────────────────────────────────────────────────

/** Every problem with the repository at `root`, and the font files SOURCES.md lists. */
export function checkFonts(root) {
  const fontsDir = join(root, FONTS);
  if (!existsSync(join(fontsDir, SOURCES))) {
    return { problems: [`${FONTS}/${SOURCES} is missing`], files: [] };
  }
  const { entries, problems } = parseSources(readFileSync(join(fontsDir, SOURCES), 'utf8'));
  if (entries.length === 0) problems.push(`${FONTS}/${SOURCES} lists no files`);
  const files = entries.map((entry) => entry.file);
  problems.push(...checksumProblems(fontsDir, entries));
  problems.push(...folderProblems(fontsDir, new Set(files)));
  const fonts = files.filter((file) => /\.(woff2?|ttf|otf)$/.test(file));
  const listed = new Set(fonts.map((file) => `${FONTS}/${file}`));
  for (const file of styleFiles(root)) {
    problems.push(...fontFaceProblems(readFileSync(join(root, file), 'utf8'), file, listed));
  }
  return { problems, files };
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const { problems, files } = checkFonts(root);
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error(`\n${problems.length} problem(s) with fonts. See ${FONTS}/${SOURCES}.`);
    process.exitCode = 1;
  } else {
    console.log(`Every font file matches ${SOURCES} (${files.length} files checked).`);
  }
}

// Run the check only when executed directly, not when the tests import it.
// The path Node was given may pass through a symbolic link; the module's own URL never does.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
