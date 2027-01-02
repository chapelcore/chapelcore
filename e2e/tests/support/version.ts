// version.ts — read the project's version from version.json.
// Why: the admin and site tests check that what the page shows (and the API reports) equals
// the version written in version.json, the only place the version is written (CLAUDE.md,
// Versioning).
// How it connects: used by admin.spec.ts, web.spec.ts, accessibility.spec.ts and visual.spec.ts;
// the path is VERSION_FILE from stack/settings.mjs, which also hands it to the API
// (CHAPELCORE_VERSION_PATH).
import { readFile } from 'node:fs/promises';
import { VERSION_FILE } from '../../stack/settings.mjs';

/** What version.json says: the version and the release codename (null before 1.0.0). */
export async function readVersion(): Promise<{ version: string; codename: string | null }> {
  const parsed = JSON.parse(await readFile(VERSION_FILE, 'utf8')) as {
    version: string;
    codename: string | null;
  };
  return { version: parsed.version, codename: parsed.codename };
}
