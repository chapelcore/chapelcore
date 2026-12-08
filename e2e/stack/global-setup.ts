// global-setup.ts — stand in for cron while the end-to-end tests run.
// Why: on a real server cron records a scheduler heartbeat every 5 minutes, and /health says
// "degraded" when the last one is more than 10 minutes old. prepare-api.mjs records one, but a
// run started later (Playwright's --ui or --watch) would find it stale and every "ok" test
// would fail for the wrong reason (phase-1.md §6.6).
// How it connects: playwright.config.ts lists it as `globalSetup`. It records a heartbeat now
// and every 30 seconds, with the same explicit settings as the test API (settings.mjs), and
// stops when the run ends.
import { execFile } from 'node:child_process';
import { APIS, LARAVEL_DIR } from './settings.mjs';

const EVERY_MS = 30_000;

export default function globalSetup(): () => void {
  const beat = (): void => {
    execFile(
      'php',
      [`${LARAVEL_DIR}artisan`, 'chapelcore:heartbeat'],
      { cwd: LARAVEL_DIR, env: { ...process.env, ...APIS.ok.env } },
      (error, _stdout, stderr) => {
        if (error !== null) {
          console.error(`Scheduler heartbeat failed: ${stderr.trim() || error.message}`);
        }
      },
    );
  };
  beat();
  const timer = setInterval(beat, EVERY_MS);
  return () => {
    clearInterval(timer);
  };
}
