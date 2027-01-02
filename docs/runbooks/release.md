# Runbook — Release and deploy

> How a change reaches the test site and the live site, what the deploy does when something goes
> wrong, and how to do each step by hand. The server's layout, keys, PHP and cron are in
> [hosting.md](hosting.md); the GitHub settings (environments, secrets, rulesets) are in
> [github-repository.md](github-repository.md).
> **Last verified:** 2026-12-07 on test (iteration 1.9), and on production with the hand deploy
> of 2026-12-09 and the first workflow deploy of 2026-12-11 (iteration 1.10). §7's build and check
> commands again on 2027-01-01 (iteration 2.5).
> **Review:** at every release, and whenever the deploy workflow or the scripts change.

**Your ChapelCore folder** means the folder you cloned the repository into. `<env>` is `test` or
`prod` (the folder under `~/chapelcore/` on the server); `<id>` is a release id, such as
`20261207T182843Z-7193fd3d3c04` (UTC time, then the first 12 characters of the commit).

## 1. How a release moves

| Push to | Deploys | Waits for |
|---|---|---|
| `staging` | `https://test.libbynaz.org` and `https://api.test.libbynaz.org` | nothing |
| `main` | `https://libbynaz.org/admin` and `https://api.libbynaz.org` | your **Approve** on the `production` environment |

(`dev` never deploys.) The workflow is `.github/workflows/deploy.yml`, with two jobs:

1. **`build`** has no secrets. It builds one archive with `scripts/deploy/build-release.mjs`,
   checks it, and uploads it with `server.sh` and a checksum file.
2. **`deploy (<env>)`** holds the SSH key. It copies the three files to
   `~/chapelcore/<env>/incoming/<id>/`, checks the checksums, and runs `server.sh` over SSH:
   - `prepare` unpacks the release, links `shared/`, runs the doctor and then the database
     migrations, **from the new release**. `current` is not touched. If anything fails here the
     new release is removed and the site keeps serving the old one.
   - `switch` points `current` at the new release in one rename.
   - `check-deploy.mjs poll` asks `/health` until it reports the new release id (up to 3
     minutes: PHP can keep serving the old release for a short time after the switch), then
     `verify` checks the sites' headers, CORS and the `.well-known` file.
   - `finish` removes the upload, keeps the newest five releases (and the one just replaced) and
     frees the lock.

A run to `main` stops at the **Approve** button until you review and approve it in the run's page.

Where to look: the repository's **Actions** tab, then the run, then the `deploy` job's log. To
see what is live: `curl -s https://api.test.libbynaz.org/health` shows the `release` id.

## 2. What happens when a deploy fails

| Where it fails | What the server is left with | What the workflow does |
|---|---|---|
| `build` (tests, archive checks) | Nothing changed | Stops; fix and push again |
| Upload or checksum, including an SSH connection that times out | Nothing changed (at most `incoming/<id>/`) | Removes `incoming/<id>/` when it can still connect. Safe to re-run (§3) |
| `prepare`: the doctor reports `down`, or a migration fails | The new release is removed, `current` unchanged | Stops, then runs `finish`. The log has the doctor's lines and their fixes (§5) |
| After `switch`: the poll or `verify` fails, or the run is **canceled** | `current` points at the new release | Runs `rollback.sh`, which points `current` back at the release it read before the switch, and waits until the failed id no longer answers. The job is red |
| The `switch` SSH connection drops | Either release may be live | Same rollback (it is safe when the switch never happened) |

Test has shown the after-switch rollback: on 2026-12-07 a release that left out `public/index.php`
was rolled back automatically, and so was a deploy canceled after the switch.

**A rollback does not undo migrations.** The doctor and the migrations ran before the switch, so a
migration already changed the database. That is why every migration must work with the release
before it (backward compatible, [PLAN.md](../../PLAN.md)).

## 3. Re-running, canceling and the deploy slot

- **After a deploy got past `prepare`, use "Re-run all jobs", never "Re-run failed jobs".** The
  server refuses a finished release with the same id, and "Re-run failed jobs" reuses the old
  build. "Re-run all jobs" builds a new archive with a new id (the time in the id changes), so
  the release that goes live has a different id from the failed attempt's.
- **A run that failed at the upload or checksum** (for example `ssh: connect … Connection timed
  out`) changed nothing on the server: run it again with "Re-run all jobs".
- A run that waits for **Approve** keeps its slot: a newer push to the same branch waits behind
  it as pending, and a still newer push replaces that pending one. Approve or cancel the waiting
  run to let the next start. Don't cancel a waiting run you didn't start without asking its owner.
- There is one slot per environment (test, production), so a deploy to test never waits for one
  to production.
- **Canceling a running deploy** after the switch rolls it back (§2). Canceling during `prepare`
  stops the workflow, and its tidy-up step frees the lock unless the `prepare` on the server is
  still running. If it is, it can still run the migrations and leave a prepared release behind a
  held lock: see §4.

## 4. The lock

`~/chapelcore/<env>/.deploy.lock/` exists while a deploy runs. Its `holder` file is one line:

```
<id> run=<run id>-<attempt> pid=<process id> started=<UTC time>
```

- `finish` removes it, even after a failure. A new `prepare` while it exists is refused and prints
  the holder.
- A lock older than **30 minutes** is reported, but **nothing removes it for you**.
- **A `prepare` that was killed** (a canceled run, a dropped connection) leaves `releases/<id>/`
  without its `.prepared` marker, and `switch` refuses an unfinished release. Re-running the
  *same* build ("Re-run failed jobs", only before `prepare` finished) starts that id over. A
  new build ("Re-run all jobs" or a new push) has a new id and leaves the half-made folder until
  it is removed by hand (below); it is also refused while the lock is still held.
- **To remove a stuck lock by hand**, first check on the Actions tab that no deploy to that
  environment is running, then on the server check that the holder's process is gone
  (`kill -0 <pid>` prints an error when it is):

  ```bash
  ssh cc-host
  cat ~/chapelcore/<env>/.deploy.lock/holder
  kill -0 <pid from that line>
  rm -r ~/chapelcore/<env>/.deploy.lock
  ```

  Then remove any `releases/*.partial` folder and any folder named like a release id
  (`<UTC time>-<commit>`) that has no `.prepared` file. Never remove the folder `current` points at.
- Before doing anything else by hand in `~/chapelcore/<env>/`, check that `.deploy.lock` doesn't exist.

## 5. When the doctor or a migration fails during `prepare`

Both run on the server, from the new release. The deploy log shows their output.

**The doctor** prints one line per check and a `Fix:` line under each problem:

```
down      app.url              APP_URL is http://localhost:8000, not an https:// address
                               Fix: Set APP_URL to the site's https:// address.
```

`down` stops the deploy; `degraded` does not. Fix the setting named (usually in
`~/chapelcore/<env>/shared/.env`, or in cPanel for PHP), then use **Re-run all jobs**. No new
commit is needed. To see the report on the server yourself:

```bash
php ~/chapelcore/<env>/current/api/artisan chapelcore:doctor
```

It exits 1 when any check is `down`, which is what stops the deploy. The meaning of
each check is in [DOMAIN-MODEL §5.8](../design/DOMAIN-MODEL.md); the article
[Run the doctor and read its output](../help/setup/run-the-doctor.md) is the plain-language version.

**A migration** that fails stops the deploy before the switch, and the site keeps the old
release. MariaDB can't undo a half-run table change, so a failed migration can leave a table
behind that the next attempt trips over. Read the error in the log, then:

1. Look at what the migration made in phpMyAdmin.
2. Fix the migration in the repository (a new commit) and drop the half-made table by hand if
   needed. Only the failed migration's own tables.
3. Merge the fix to `staging` (or `main`), so the deploy runs again.

Never edit a migration that has already run on production; add a new one.

## 6. The `shared/.env` template

Each environment has one file, `~/chapelcore/<env>/shared/.env`, mode `600`, made by hand. Every
release links to it, so it survives deploys. It is never in git, chat or logs.

Make the key first (it prints the value for `APP_KEY`):

```bash
mkdir -p ~/chapelcore/<env>/shared/.well-known
php -r 'echo "base64:" . base64_encode(random_bytes(32)) . "\n";'
```

Test:

```
APP_NAME=ChapelCore
APP_ENV=production
APP_KEY=<the base64 line above>
APP_DEBUG=false
APP_URL=https://api.test.libbynaz.org
DB_CONNECTION=mariadb
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=<cpanel-user>_chapelcore_test
DB_USERNAME=<cpanel-user>_cc_test
DB_PASSWORD=<from your password manager>
CACHE_STORE=database
CHAPELCORE_API_PREFIX=
CHAPELCORE_CORS_ORIGINS=https://test.libbynaz.org
CHAPELCORE_TRUSTED_PROXIES=
CHAPELCORE_ENV=test
CHAPELCORE_TLS_HOSTS=test.libbynaz.org,api.test.libbynaz.org
```

Production differs in these lines (`_prod` in the database and user names, a **different**
`APP_KEY`, and both origins, because `www` doesn't redirect, [hosting.md §4](hosting.md)):

```
APP_URL=https://api.libbynaz.org
CHAPELCORE_CORS_ORIGINS=https://libbynaz.org,https://www.libbynaz.org
CHAPELCORE_ENV=production
CHAPELCORE_TLS_HOSTS=libbynaz.org,api.libbynaz.org
```

`CHAPELCORE_TRUSTED_PROXIES` stays empty (hosting.md §1). The deploy also needs
`~/chapelcore/<env>/shared/.well-known/chapelcore-check.txt` (a file containing `chapelcore`):

```bash
printf 'chapelcore\n' > ~/chapelcore/<env>/shared/.well-known/chapelcore-check.txt
chmod 600 ~/chapelcore/<env>/shared/.env
```

The settings are explained in `apps/api/laravel/.env.example`. After a change to `shared/.env`,
the next request uses it (the API caches no configuration yet; phase-1.md E5).

## 7. A manual deploy

Use this for the first deploy of an environment, or when GitHub Actions isn't available. It runs
the same `server.sh` commands as the workflow. From your ChapelCore folder, on a clean checkout
of the commit to deploy, with Node 24 (`fnm use`) and its packages installed (`pnpm install`):

```bash
export CHAPELCORE_API_BASE=https://api.test.libbynaz.org CHAPELCORE_DEPLOY_WEB=true
export CHAPELCORE_SITE_NAME='Libby Church of the Nazarene' CHAPELCORE_SITE_LOGO=libby
pnpm deploy:build --env test
ID=$(basename dist/deploy/*.tar.gz .tar.gz); echo "$ID"
pnpm deploy:check dist/deploy/$ID.tar.gz
```

The name and logo are Libby's, as `deploy.yml` sets them; another church sets its own name
and leaves `CHAPELCORE_SITE_LOGO` empty.

(For production use the production address, the same name and logo, set
`CHAPELCORE_DEPLOY_WEB=false`, pass `--env production`, and use `prod` in the folder and
`server.sh` arguments below. Production's archive holds no `web/`, since the old site keeps
`/`.) Upload, using your own SSH alias for the server (here `cc-host`):

```bash
ssh cc-host "mkdir -p 'chapelcore/test/incoming/$ID'"
scp dist/deploy/$ID.tar.gz dist/deploy/server.sh dist/deploy/checksums.sha256 cc-host:chapelcore/test/incoming/$ID/
```

Prepare, and read its output. `current` is untouched:

```bash
ssh cc-host "cd 'chapelcore/test/incoming/$ID' && sha256sum -c checksums.sha256 && sh server.sh prepare test $ID"
```

Switch. It prints the old target (for example `releases/20261207T182843Z-7193fd3d3c04`): write it down.

```bash
ssh cc-host "sh 'chapelcore/test/incoming/$ID/server.sh' switch test $ID"
```

Wait until the new id answers (up to a few minutes), check the frontends the way the workflow
does, then finish:

```bash
export CHAPELCORE_SITE_URL=https://test.libbynaz.org
node scripts/deploy/check-deploy.mjs poll $ID
node scripts/deploy/check-deploy.mjs verify $ID --env test
ssh cc-host "sh 'chapelcore/test/incoming/$ID/server.sh' finish test $ID"
```

(For production, `CHAPELCORE_SITE_URL=https://libbynaz.org` and `--env production`: `verify` then
also checks that the old home page still answers and isn't a ChapelCore page.) If `poll` or
`verify` fails, roll back (§8) before `finish`.

To check the result, `ls -l chapelcore/test` should show `current -> releases/<id>` and no
`.deploy.lock`.

When you write a `RELEASE` file by hand, use `printf '%s\n' <id> > RELEASE`: a byte-order mark
from a Windows editor makes `/health` fail with a 500.

## 8. A manual rollback

Point `current` back at the previous release: the folder name `switch` printed. If you don't
have it, pick the newest release that has a `.prepared` file other than the one `current`
points at (`ls -t ~/chapelcore/<env>/releases`, `ls ~/chapelcore/<env>/releases/<id>/.prepared`). With the repository's own script, which checks its
arguments:

```bash
ssh cc-host "sh -s -- test releases/<old id>" < scripts/deploy/rollback.sh
```

or the two commands it runs:

```bash
cd ~/chapelcore/<env> && ln -sfn releases/<old id> current.next && mv -T current.next current
```

Then wait for `/health` to report the old id (the same short delay as after a switch). Migrations
are not undone (§2).

## 9. Production

Production deploys like test, from `main` instead of `staging`, and only after your **Approve** on
the `production` environment (§1). It serves the API at `https://api.libbynaz.org` and only the
admin, at `https://libbynaz.org/admin` through the link `public_html/admin`
([hosting.md §4](hosting.md)); the old site keeps `/`, and `verify` checks on every production
deploy that its home page still answers and isn't a ChapelCore page.

A release reaches production in three PRs: the release PR into `dev` (CHANGELOG, `version.json`),
then `dev` → `staging` (test deploys; you check it in the browser), then `staging` → `main` (you
Approve, production deploys). The `main` merge commit is tagged `vX.Y.Z`.

A promotion PR can fail the screenshot comparison when CI's runner image has changed. New pictures
go through `dev` ([development.md §9.7](development.md#97-a-playwright-update-fails-the-visual-check)).

It needs: the `production` environment, its SSH key with `restrict` and five secrets
([github-repository.md P1](github-repository.md), [hosting.md §2](hosting.md)); `shared/.env`
(§6, with both site origins in `CHAPELCORE_CORS_ORIGINS`); the admin link
([hosting.md §4](hosting.md)); and the cron line ([hosting.md §8](hosting.md)). The first deploy
of a new environment is a hand deploy (§7), which runs its first migration.
