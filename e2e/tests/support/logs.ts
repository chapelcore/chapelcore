// logs.ts — find a reference code in the API's log files.
// Why: the tests prove an error reached the API's own log by looking for its reference code
// (phase-1.md §6.6). The log file is named after the date, and a run can cross UTC midnight,
// so every chapelcore-*.log in the folder is searched.
// How it connects: used by smoke.spec.ts and, from checkpoint 4, error-reporting.spec.ts.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The lines of every `chapelcore-*.log` file in `folder` that contain `reference`.
 * A folder that doesn't exist yet has no lines.
 */
export async function logLinesWith(folder: string, reference: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(folder);
  } catch {
    return [];
  }
  const lines: string[] = [];
  for (const name of names.filter((n) => /^chapelcore-.*\.log$/.test(n))) {
    const text = await readFile(join(folder, name), 'utf8');
    lines.push(...text.split('\n').filter((line) => line.includes(reference)));
  }
  return lines;
}
