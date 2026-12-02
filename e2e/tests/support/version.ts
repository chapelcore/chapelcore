// version.ts — read the project's version from version.json.
// Why: the admin test checks that the admin's version and the API's both equal the one
// written in version.json, the only place the version is written (CLAUDE.md, Versioning).
// How it connects: used by admin.spec.ts; the path comes from the stack settings, which also
// hand it to the API (CHAPELCORE_VERSION_PATH).
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const VERSION_FILE = fileURLToPath(new URL('../../../version.json', import.meta.url));

/** What version.json says: the version and the release codename (null before 1.0.0). */
export async function readVersion(): Promise<{ version: string; codename: string | null }> {
  const parsed = JSON.parse(await readFile(VERSION_FILE, 'utf8')) as {
    version: string;
    codename: string | null;
  };
  return { version: parsed.version, codename: parsed.codename };
}
