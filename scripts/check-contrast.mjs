// check-contrast.mjs — fails the build if any approved color pair misses its WCAG AA contrast.
// Why: CLAUDE.md step 8 requires WCAG AA contrast in light and dark mode. Every theme lists which
// text and control colors may sit on which backgrounds; this gate checks each of those pairs, in
// both modes, for every theme and every ChapelCore brand kit (docs/plans/phase-2.md §6.2 step 2).
// How it connects: run as `pnpm check:contrast`. Themes are
// libs/shared/theme/<name>/tokens.json, kits libs/shared/brand/<kit>/tokens.json; the rules and
// the math are in scripts/lib/contrast.mjs. Node built-ins only, so it needs no install.
// Tested by check-contrast.test.mjs.

import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  brandPairs,
  brandProblems,
  formatRatio,
  themePairs,
  themeProblems,
} from './lib/contrast.mjs';

/** The tokens.json in each folder directly under `dir`, sorted by folder name. */
function tokenFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(dir, entry.name, 'tokens.json'))
    .filter((file) => existsSync(file))
    .sort();
}

/** One line per pair: the foreground, the background, the minimum and the light and dark ratios. */
function pairLines(pairs) {
  const rows = new Map();
  for (const pair of pairs) {
    const key = `${pair.foreground} on ${pair.background}`;
    const row = rows.get(key) ?? { key, minimum: pair.minimum };
    row[pair.mode] = formatRatio(pair.ratio, pair.minimum);
    rows.set(key, row);
  }
  const width = Math.max(0, ...[...rows.keys()].map((key) => key.length));
  return [...rows.values()].map(
    (row) =>
      `  ${row.key.padEnd(width)}  needs ${String(row.minimum).padEnd(3)}  ` +
      `light ${row.light ?? '-'}  dark ${row.dark ?? '-'}`,
  );
}

/**
 * Checks every theme and brand kit under `root`. Returns the report's lines and the problems,
 * each problem prefixed with its file.
 */
export function checkContrast(root) {
  const lines = [];
  const problems = [];
  const groups = [
    { files: tokenFiles(join(root, 'libs/shared/theme')), pairs: themePairs, check: themeProblems },
    { files: tokenFiles(join(root, 'libs/shared/brand')), pairs: brandPairs, check: brandProblems },
  ];
  for (const { files, pairs, check } of groups) {
    for (const file of files) {
      const name = relative(root, file);
      let tokens;
      try {
        tokens = JSON.parse(readFileSync(file, 'utf8'));
      } catch (error) {
        problems.push(`${name}: not valid JSON (${error.message})`);
        continue;
      }
      try {
        lines.push(name, ...pairLines(pairs(tokens)));
        problems.push(...check(tokens).map((problem) => `${name}: ${problem}`));
      } catch (error) {
        problems.push(`${name}: could not be checked (${error.message})`);
      }
    }
  }
  if (groups[0].files.length === 0) problems.push('libs/shared/theme: no theme found');
  if (groups[1].files.length === 0) problems.push('libs/shared/brand: no brand kit found');
  return { lines, problems };
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const { lines, problems } = checkContrast(root);
  console.log(lines.join('\n'));
  if (problems.length > 0) {
    console.error(`\n${problems.join('\n')}`);
    console.error(
      `\n${problems.length} contrast problem(s). Themes: libs/shared/theme/README.md; ` +
        'brand kits: libs/shared/brand/README.md.',
    );
    process.exitCode = 1;
  } else {
    console.log('\nEvery approved pair passes WCAG AA in light and dark mode.');
  }
}

// Run the check only when executed directly, not when the tests import it.
// The path Node was given may pass through a symbolic link; the module's own URL never does.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
