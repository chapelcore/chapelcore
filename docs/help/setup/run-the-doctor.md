# Run the doctor and read its output

The doctor is a command that checks the server ChapelCore runs on and says how to fix each
problem. A deploy runs it automatically before anything goes live, and stops if any check is
`down`.

## Run it yourself

Over SSH, from the release that is live:

```bash
php ~/chapelcore/test/current/api/artisan chapelcore:doctor
```

On your own machine, from your ChapelCore folder:

```bash
php apps/api/laravel/artisan chapelcore:doctor
```

## Read the output

Each check is one line: its status, its name and what it found. A line that isn't `ok` has a
`Fix:` line under it.

```
ChapelCore doctor (test)

ok        php.version          PHP 8.5.12
degraded  scheduler.heartbeat  Last heartbeat at 2026-11-23T20:19:49.841Z, more than 10 minutes ago
                               Fix: Add the cron line from the hosting runbook §8.
down      app.url              APP_URL is http://localhost:8000, not an https:// address
                               Fix: Set APP_URL to the site's https:// address.

Result: down (1 down, 1 degraded)
```

| Status | Meaning |
|---|---|
| `ok` | Nothing to do |
| `degraded` | Works, but needs attention soon. A deploy continues |
| `down` | Must be fixed. A deploy stops, and the command exits with code 1 |

## The checks

| Name | What it looks at |
|---|---|
| `php.version` | PHP is 8.4 or newer ([Choose PHP 8.5](choose-php-8-5.md)) |
| `php.extensions` | Every required extension is on |
| `php.argon2` | Argon2id is available for passwords (if not, bcrypt is used and the check is `degraded`) |
| `database.charset` | The database and its tables use `utf8mb4` ([Create the database](create-the-database.md)) |
| `storage.writable` | The API can write to its `storage` folder |
| `scheduler.heartbeat` | The cron job ran in the last 10 minutes ([Add the cron job](add-the-cron-job.md)) |
| `app.url` | `APP_URL` starts with `https://` |
| `app.debug` | Debug mode is off on the live site |
| `tls.certificate` | Each address in `CHAPELCORE_TLS_HOSTS` has at least 30 days left ([certificates](automatic-lets-encrypt-certificates.md)); under 30 days is `degraded`, under 7 is `down` |

## Fix a problem

Most fixes are one setting in `~/chapelcore/<env>/shared/.env` (for example `APP_URL`). Edit it,
run the doctor again to see the line turn `ok`, then re-run the deploy ("Re-run all jobs"
on the run's page). You don't need a new commit.

## Try a problem on purpose

To see how the doctor reports one without changing anything, put a setting in front of the command.
It applies to that run only:

```bash
CHAPELCORE_ENV=test APP_URL=http://localhost:8000 php apps/api/laravel/artisan chapelcore:doctor
```

The report shows `app.url` as `down`, with its fix, and exits 1. On a machine with no
`CHAPELCORE_TLS_HOSTS` set, `tls.certificate` is `down` as well ("No hosts were given to
check"), and `scheduler.heartbeat` is often `degraded`, so expect other lines to fail too.
