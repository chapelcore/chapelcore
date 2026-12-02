// access-log.ts — read the API's own access log, one request per line.
// Why: Playwright doesn't show a CORS preflight (OPTIONS) as a request, so the only evidence
// that the browser sent one is the server's own log (phase-1.md §6.6, risk R19).
// How it connects: used by error-reporting.spec.ts; the log file is APIS.ok.log from
// stack/settings.mjs, written by `php -S` (its lines look like
// `[Wed Dec 2 18:48:08 2026] 127.0.0.1:41216 [GET] URI: /health`).
import { readFile } from 'node:fs/promises';

/** The `[METHOD] URI: /path` request lines of the access log, in order, e.g. `OPTIONS /health`. */
export async function requestsInAccessLog(file: string): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    return [];
  }
  const requests: string[] = [];
  for (const match of text.matchAll(/\[([A-Z]+)\] URI: (\S+)/g)) {
    requests.push(`${match[1] ?? ''} ${match[2] ?? ''}`);
  }
  return requests;
}
