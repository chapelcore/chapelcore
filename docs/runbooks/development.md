# Runbook — Local development

> What you need on your machine to build and test ChapelCore, and how to set it up.
> Verified by a fresh install on Ubuntu 24.04, under WSL (Windows Subsystem for Linux) or
> on its own. macOS and other Linux systems aren't written up yet.
> **Last verified:** 2026-11-16 (a fresh WSL install, Phase 1 iteration 1.5). §9 (end-to-end tests and contract suite) verified 2026-12-02 (iteration 1.8), its end-to-end part again 2027-01-01 (iteration 2.5), and §9.5–9.7 (the screenshot comparisons) 2027-01-01 (iteration 2.6), except that the situations of a hotfix, a Dependabot pull request and a new runner image haven't been gone through. §10 (the component library) verified 2026-12-30 (iteration 2.4).

Only commands that have been run successfully are listed here. The everyday commands
(tests, formatting, checks) are in [CLAUDE.md → Commands](../../CLAUDE.md#commands).

**Your ChapelCore folder** means the folder you cloned the repository into, for example
`~/projects/chapelcore`. Commands below assume you start in it.

## 1. Versions

| Tool | Version | Pinned in |
|---|---|---|
| Node | 24 LTS (24.22.3 verified) | `.nvmrc` |
| pnpm | 12.14.0 | `package.json` → `packageManager` |
| PHP | 8.5 (8.4 is the oldest supported) | CI matrix, `.github/workflows/ci.yml` |
| Composer | 2.10.3 | `.github/actions/setup-php/action.yml` (CI); §2.1 installs the same |
| MariaDB | 11.4 (11.4.13 verified) | Matches the production host; CI's `mariadb:11.4.13` service |

The PHP core needs only `mbstring`. The Laravel API needs the extensions listed in
[DOMAIN-MODEL §5.8](../design/DOMAIN-MODEL.md), with `pdo_mysql` for MariaDB;
`php artisan chapelcore:doctor` names any that are missing (§6.6). To install them, see
§2.1. Check what you have:

```bash
php --version
```

```bash
composer --version
```

## 2. One-time setup

### 2.1 PHP, MariaDB and Composer

Verified 2026-11-13 on Ubuntu 24.04 (arm64). Each command can be run again safely; apt
reports "already the newest version" for what is installed.

Open a terminal and run `cd ~` first. A new WSL terminal opens in your Windows folder
(`/mnt/c/...`).

**Git and unzip.** Composer and fnm both need `unzip`:

```bash
sudo apt install -y git unzip
```

**PHP 8.5**, from the ondrej PPA (the usual source of current PHP for Ubuntu):

```bash
sudo apt update
```

```bash
sudo apt install -y software-properties-common
```

```bash
sudo add-apt-repository -y ppa:ondrej/php
```

```bash
sudo apt install -y php8.5-cli php8.5-bcmath php8.5-curl php8.5-intl php8.5-mbstring php8.5-mysql php8.5-xml php8.5-zip
```

```bash
sudo update-alternatives --set php /usr/bin/php8.5
```

These packages give every extension the doctor checks; OPcache is built into PHP 8.5.
`php --version` should show `PHP 8.5.x`. To test on 8.4 as CI does (optional), install the
same packages with `php8.4-` in place of `php8.5-`.

The PPA says it is moving to `packages.sury.org`; Ubuntu 24.04 can keep using it for
now. These steps change when its author publishes how to move.

**MariaDB 11.4**, from MariaDB's own repository (Ubuntu 24.04 ships an older version).
Download MariaDB's setup script and check it before running it:

```bash
cd ~ && curl -fsSLO https://r.mariadb.com/downloads/mariadb_repo_setup
```

See which version it is (this reads the file without running it):

```bash
grep -m1 '^version=' mariadb_repo_setup
```

Find that version's checksum in the "Versions" table at the bottom of
[MariaDB Package Repository Setup and Usage](https://mariadb.com/docs/server/server-management/install-and-upgrade-mariadb/installing-mariadb/binary-packages/mariadb-package-repository-setup-and-usage),
put it in place of `<checksum>`, and check the file. It must print
`mariadb_repo_setup: OK`; if it doesn't, stop:

```bash
echo "<checksum>  mariadb_repo_setup" | sha256sum -c -
```

Then add the repository (kept on the 11.4 line the host runs, without MaxScale, a proxy
we don't use), install, start and clean up:

```bash
sudo bash mariadb_repo_setup --mariadb-server-version=mariadb-11.4 --skip-maxscale
```

```bash
sudo apt install -y mariadb-server mariadb-client
```

```bash
sudo service mariadb start
```

If installing or starting fails with "Address already in use", something else is using
port 3306: another database, or MariaDB in a second WSL distro, because WSL distros share
one network. Stop that one, then finish the install:

```bash
sudo dpkg --configure -a
```

Clean up the setup script:

```bash
rm mariadb_repo_setup
```

`mariadb --version` should show `11.4.x`. If a repository file was already there, the
script keeps it as `mariadb.sources.old_1.disabled`, which apt ignores.

**Composer 2.10.3** (the version CI uses), through Composer's installer with its
signature checked. The second command must print `Installer verified`:

```bash
cd ~ && php -r "copy('https://getcomposer.org/installer', 'composer-setup.php');"
```

```bash
php -r "if (hash_file('sha384', 'composer-setup.php') === trim(file_get_contents('https://composer.github.io/installer.sig'))) { echo 'Installer verified'.PHP_EOL; } else { echo 'Installer corrupt'.PHP_EOL; unlink('composer-setup.php'); exit(1); }"
```

```bash
php composer-setup.php --version=2.10.3 && rm composer-setup.php
```

```bash
sudo mv composer.phar /usr/local/bin/composer
```

`composer --version` should show `Composer version 2.10.3`.

### 2.2 Get the code

```bash
git clone https://github.com/chapelcore/chapelcore.git ~/projects/chapelcore
```

```bash
cd ~/projects/chapelcore
```

### 2.3 Node and pnpm

**fnm**, the Node version manager ([fnm](https://github.com/Schniz/fnm)), if you don't
have it yet:

```bash
cd ~ && curl -fsSL -o fnm-install.sh https://fnm.vercel.app/install
```

```bash
bash fnm-install.sh --release v1.39.0 && rm fnm-install.sh
```

```bash
source ~/.bashrc
```

fnm publishes no checksum for this script; it's the same `install.sh` as in fnm's GitHub
repository. The script adds fnm to `~/.bashrc` with automatic switching off.
`fnm --version` should show `fnm 1.39.0`.

**Node.** From your ChapelCore folder:

```bash
fnm install
```

This reads `.nvmrc` and installs Node 24 if it isn't already installed. If fnm's
automatic switching is off (the default), switch by hand in each new terminal:

```bash
fnm use
```

**pnpm**, through Corepack (included with Node 24). This adds a `pnpm` launcher to the
active Node version only; other Node versions keep their own pnpm:

```bash
corepack enable pnpm
```

Check it. Corepack downloads the pinned version on first use, so expect `12.14.0`:

```bash
pnpm --version
```

## 3. Each session

From your ChapelCore folder:

```bash
fnm use
```

```bash
pnpm install
```

```bash
composer install --working-dir=libs/shared/contract
```

```bash
composer install --working-dir=libs/php/native/core
```

```bash
composer install --working-dir=apps/api/laravel
```

MariaDB must be running for the Laravel app and its tests. A new Ubuntu 24.04 WSL install
uses systemd and starts MariaDB by itself. On older WSL setups without systemd, start it
after each restart of WSL (or use `/etc/wsl.conf`, see §6.1):

```bash
sudo service mariadb start
```

Then run any of the checks in [CLAUDE.md → Commands](../../CLAUDE.md#commands).
The end-to-end tests also need the browsers installed once (§9.1); the contract suite doesn't.

## 4. The contract (`libs/shared/contract`)

The contract turns [DOMAIN-MODEL.md](../design/DOMAIN-MODEL.md) into files a computer can
check: JSON Schemas, example data (fixtures) and `openapi.json`. The same tests run in
TypeScript and in PHP, so both languages must accept and reject exactly the same data.
How to add a schema or fixture: [libs/shared/contract/README.md](../../libs/shared/contract/README.md).

Run both test suites from your ChapelCore folder:

```bash
pnpm --filter @chapelcore/contract test
```

```bash
composer --working-dir=libs/shared/contract test
```

The TypeScript suite should end with 307 passing tests and the PHP suite with 293 (the
PHP suite also tests `ContractValidator`; the TypeScript one also tests the contract suite's
response checker). The counts grow as the model does. A separate suite runs the contract
against a running API: §9.3.

## 5. The PHP core (`libs/php/native/core`)

Plain PHP 8.4+ with no framework. It holds the business rules (model objects, the one
serializer, health and doctor rules, reference codes, redaction, the JSON logger and the
client error report parser); Laravel only wires it in (iteration 1.5). Its tests check
everything it serializes against the contract schemas.

From your ChapelCore folder:

```bash
composer --working-dir=libs/php/native/core test
```

It should end with 452 passing tests. PHPStan must report no errors:

```bash
composer --working-dir=libs/php/native/core analyse
```

## 6. The Laravel API (`apps/api/laravel`)

A thin adapter over the PHP core: routes, HTTP, the database, storage and configuration.
It serves `GET /health` and `POST /diagnostics/client-errors`, and has two commands,
`chapelcore:heartbeat` and `chapelcore:doctor`. Its tests run against a real MariaDB.

### 6.1 MariaDB service

Check that MariaDB is running:

```bash
sudo service mariadb status
```

A new Ubuntu 24.04 WSL install uses systemd and starts MariaDB by itself. On older WSL
setups without systemd, `/etc/wsl.conf` can start it when WSL starts:

```ini
[boot]
command = "service mariadb start"
```

It takes effect after `wsl --shutdown`, run from Windows PowerShell (inside Ubuntu,
`wsl` is an unrelated tool).

### 6.2 The two local databases (one time)

The app uses `chapelcore_dev` while you work with it and `chapelcore_test` for its tests.
The tests empty their database, so the two must stay separate. Both use `utf8mb4`
(CLAUDE.md security rules; MariaDB's default on many hosts is `latin1`).

Open MariaDB as its administrator (on Ubuntu, `root` signs in through `sudo`):

```bash
sudo mariadb
```

Then run these statements, choosing your own password for `chapelcore_dev`. The test
user's password must be `chapelcore_test`, because `phpunit.xml` and CI use that value
(it is a throwaway local value, not a secret):

```sql
CREATE DATABASE chapelcore_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'chapelcore_dev'@'127.0.0.1' IDENTIFIED BY 'your-dev-password';
GRANT ALL PRIVILEGES ON chapelcore_dev.* TO 'chapelcore_dev'@'127.0.0.1';

CREATE DATABASE chapelcore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'chapelcore_test'@'127.0.0.1' IDENTIFIED BY 'chapelcore_test';
GRANT ALL PRIVILEGES ON chapelcore_test.* TO 'chapelcore_test'@'127.0.0.1';
```

Then leave MariaDB and get back to your normal prompt:

```sql
exit
```

The users are tied to `127.0.0.1`, the address Laravel connects to, so when you sign in
as one of them by hand, give the host:

```bash
mariadb -h 127.0.0.1 -u chapelcore_test -pchapelcore_test chapelcore_test
```

The password follows `-p` with no space; the last word is the database to open. Type
`exit` to leave again. If the error says `Access denied for user … @'localhost'`, the
password is wrong; MariaDB shows the address's name, not `127.0.0.1`.

### 6.3 `.env` (one time)

From your ChapelCore folder, copy the example settings and create the app's encryption
key:

```bash
cp apps/api/laravel/.env.example apps/api/laravel/.env
```

```bash
php apps/api/laravel/artisan key:generate
```

Then open `apps/api/laravel/.env` in an editor (for example
`nano apps/api/laravel/.env`) and set `DB_PASSWORD` to the password you chose in
§6.2. Keep `APP_ENV=local` and `APP_DEBUG=true` on your machine; even with debug on, the
API never sends a stack trace (errors are always our JSON envelope with a reference
code). `CHAPELCORE_ENV=dev` tells the doctor this is a development machine, and an empty
`CHAPELCORE_API_PREFIX` serves the API at the root (`/health`), as on its own host name
at Libby; set it to `api` to try the same-domain layout (`/api/health`). `.env` is never
committed; each setting is explained in `.env.example`.

### 6.4 First migration (one time, and after each new migration)

This creates the tables, so far only `cache` (the rate limiter's counts live there):

```bash
php apps/api/laravel/artisan migrate
```

`php apps/api/laravel/artisan migrate:status` shows which migrations have run.

### 6.5 Run the API

```bash
php apps/api/laravel/artisan serve
```

It listens on `http://localhost:8000` until you press Ctrl+C. In a second terminal, from
your ChapelCore folder:

```bash
curl -i http://localhost:8000/health
```

A new install answers `degraded` ("Scheduled tasks have not run recently") until the
first heartbeat, and again whenever the heartbeat is old, because cron doesn't run on
your machine. Record one by hand (it prints nothing when it works):

```bash
php apps/api/laravel/artisan chapelcore:heartbeat
```

Ask again with the same `curl`; the answer is now `ok`.

Every response carries an `X-Request-Id` reference code. When a request writes to the
log (an error, or an accepted client-error report), its lines in
`apps/api/laravel/storage/logs/` carry the same code.

### 6.6 The doctor

The doctor checks this server and prints a fix for each problem:

```bash
php apps/api/laravel/artisan chapelcore:doctor
```

On your machine expect `ok`, or `degraded` when the heartbeat is old; either way the exit
code is 0. It exits 1 when any
check is `down`; the deploy relies on that. To see how it judges another environment
without editing `.env`, put settings in front of the command. Settings given this way
win over `.env` for that one run:

```bash
CHAPELCORE_ENV=test APP_URL=http://localhost:8000 php apps/api/laravel/artisan chapelcore:doctor
```

That run reports `app.url` (an `http://` address) and `tls.certificate` (no hosts in
`CHAPELCORE_TLS_HOSTS`) as `down`, each with its fix, and exits 1.

### 6.7 Tests and checks

From your ChapelCore folder, with MariaDB running:

```bash
composer --working-dir=apps/api/laravel test
```

It should end with 123 passing tests. PHPStan (with Larastan) must report no errors:

```bash
composer --working-dir=apps/api/laravel analyse
```

Formatting (Pint, Laravel preset) and the audit are in
[CLAUDE.md → Commands](../../CLAUDE.md#commands).

## 7. The TypeScript core (`libs/ts/native/core`)

The npm package `@chapelcore/core`: plain TypeScript with no framework and no run-time
dependencies. It holds the types generated from the contract, the API client, redaction,
client error reports and the error reporter; the admin and the site (§8) import it. `tsc`
builds it to `dist/`.

From your ChapelCore folder:

```bash
pnpm --filter @chapelcore/core test
```

It should end with 235 passing tests. The API client's tests start a small HTTP server of
their own, so neither the Laravel API nor MariaDB has to be running. ESLint and the type
check must report no errors:

```bash
pnpm --filter @chapelcore/core lint
```

```bash
pnpm --filter @chapelcore/core type-check
```

To build `dist/`:

```bash
pnpm --filter @chapelcore/core build
```

### 7.1 After a schema change

The files in `src/generated/` and `src/types.ts` are written by a script, never by hand.
After you change a schema in `libs/shared/contract/schemas`, regenerate them and commit
the result:

```bash
pnpm --filter @chapelcore/core generate
```

Until you do, the core's tests fail: a drift test compares the files with what the script
would write.

## 8. The admin and the site (`apps/admin/nuxt`, `apps/web/nuxt`)

Two Nuxt apps, both built to static files by `nuxt generate`. The admin
(`@chapelcore/admin`) runs only in the browser, under `/admin/`, and for now has one page, the API's
health, inside its shell (a top bar and a navigation). The site (`@chapelcore/web`) is prerendered HTML, for now a coming-soon page in Libby's
theme with the church's name and the version, and a design page at `/design` (no page links to
it) with the theme's colors, fonts and components; built with `CHAPELCORE_SITE_LOGO=libby` the
site also shows the church's seal and icons, and the design page every logo file. Both report errors in the browser to the API, which logs them
(§6.5).

### 8.1 Build the core first

The apps import the TypeScript core from its built `dist/`, not from its source. From the
root, `pnpm build`, `pnpm lint`, `pnpm type-check` and `pnpm test` build it first by
themselves; one app's own commands (`pnpm --filter @chapelcore/admin …`) don't. So once
after cloning, and again after each change in `libs/ts/native/core`:

```bash
pnpm --filter @chapelcore/core build
```

Without it, the apps' tests fail where they import `@chapelcore/core`. The component library
(§10) is different: an app that uses it compiles its source, so there is nothing to build.

### 8.2 Let the browser call the API (one time)

The apps run on other ports than the API, so the browser treats them as other sites and
the API must allow them (CORS). Open `apps/api/laravel/.env` in an editor and set:

```
CHAPELCORE_CORS_ORIGINS=http://localhost:3000,http://localhost:3001
```

A running `artisan serve` notices the change and restarts by itself ("Environment
modified. Restarting server..."). Without this line the admin's status page says "Can't
reach the API". The origins are exact, so open the apps as `localhost`, not `127.0.0.1`.

### 8.3 `.env` (only if you need it)

Each app reads its build settings from a `.env` in its own folder, which is never
committed; `.env.example` explains each setting. Without a `.env`, both apps call the
local API at `http://localhost:8000`. That is right unless your API's `.env` sets
`CHAPELCORE_API_PREFIX=api` (§6.3); then the API answers under `/api`, so copy the
example for each app:

```bash
cp apps/admin/nuxt/.env.example apps/admin/nuxt/.env
```

```bash
cp apps/web/nuxt/.env.example apps/web/nuxt/.env
```

and in both files set `CHAPELCORE_API_BASE=http://localhost:8000/api`. Each app's `.env`
also takes the church's name, `CHAPELCORE_SITE_NAME` (ChapelCore when empty). The site's
also takes `CHAPELCORE_SITE_LOGO=libby` for Libby's seal and icons, which builds only with
the name "Libby Church of the Nazarene"; the admin shows no church logo and doesn't read it.
The example's own value is the local API, so once an app has a
`.env`, its static build (§8.6) uses whatever address that file holds.

Don't set Nuxt's own `NUXT_PUBLIC_…` or `NUXT_APP_…` variables: they would replace these
settings without their checks, so the apps stop with a message naming the variable.

### 8.4 Run the apps

With the API running (§6.5), start each app in a terminal of its own; each runs until you
press Ctrl+C. The site, on `http://localhost:3000` (its design page is at `/design`):

```bash
pnpm --filter @chapelcore/web dev
```

The admin, on `http://localhost:3001/admin/`, which says "All systems OK" when the API's
health is `ok`:

```bash
pnpm --filter @chapelcore/admin dev
```

A dev server reloads the page when you change the app's code, but not when you change its
`.env` or `build-settings.ts`: stop it and start it again.

### 8.5 Tests and checks

From your ChapelCore folder, after §8.1. Neither app's tests need the API or MariaDB:

```bash
pnpm --filter @chapelcore/admin test
```

It should end with 145 passing tests.

```bash
pnpm --filter @chapelcore/web test
```

It should end with 65 passing tests. ESLint and the type check run for every package
with `pnpm lint` and `pnpm type-check` (CLAUDE.md → Commands). Four checks guard the theme,
its use and the fonts, and the `contrast` CI job runs them. The first must report that every generated
theme file is up to date:

```bash
pnpm theme:build --check
```

The second must report that every approved pair passes WCAG AA in light and dark mode:

```bash
pnpm check:contrast
```

The third must report that every color comes from the theme
([theme README](../../libs/shared/theme/README.md)):

```bash
pnpm check:colors
```

The fourth must report that every font file matches `libs/shared/fonts/SOURCES.md`:

```bash
pnpm check:fonts
```

### 8.6 Build the static files

`nuxt generate` needs the API address the browser will use and stops when neither the
command line nor the app's `.env` gives one, so a build without settings can't quietly
point at your machine. Without a `.env`, from your ChapelCore folder:

```bash
CHAPELCORE_API_BASE=http://localhost:8000 pnpm build
```

An address on the command line wins over the one in `.env`; if your apps have a `.env`
(§8.3), run `pnpm build` without it.

This builds the core, then both apps into `apps/admin/nuxt/.output/public/` and
`apps/web/nuxt/.output/public/`.

---

## 9. End-to-end tests and the contract suite (`e2e/`)

These run the real thing: real browsers drive the built admin and site, which call a real
Laravel API on a real MariaDB. They need PHP, MariaDB (§6.1) and the databases from §6.2,
so `pnpm test` does not run them.

### 9.1 Install the browsers (one time)

From your ChapelCore folder, after `pnpm install`. The first command downloads Chromium and
Firefox into `~/.cache/ms-playwright`; the second installs the system libraries they need
and asks for your password. `sudo` with fnm loses `node`, so it is given the full path:

```bash
pnpm --filter @chapelcore/e2e exec playwright install chromium firefox
```

```bash
sudo "$(which node)" e2e/node_modules/@playwright/test/cli.js install-deps chromium firefox
```

If `install-deps` stops at `apt` about a "(deprecated)" PHP repository label, run
`sudo apt-get update --allow-releaseinfo-change` and try again.

### 9.2 Run the end-to-end tests

MariaDB must be running and `chapelcore_test` must exist (§6.2).

```bash
pnpm e2e
```

It builds the core and both apps for the test stack, empties and migrates `chapelcore_test`
(it refuses to touch any other database), starts everything, runs every test in Chromium and
Firefox (the screenshot comparisons in Chromium only), and stops everything. It should end with
8 skipped and 210 passed. The eight are the screenshot comparisons, which run in CI (§9.5).

**What the two commands start** (all on `127.0.0.1`, never your own servers on 8000, 3000 or 3001):

| Port | What |
|---|---|
| 8100 | API, no prefix, database working |
| 8101 | API whose database port is closed (health says `down`) |
| 8102 | API with the prefix `api` and no CORS (started only by `pnpm contract:suite`) |
| 3100 | The site, built for 8100, without the logo setting |
| 3101 | The admin, built for 8100 |
| 3102 | The admin, built for 8101 |
| 3103 | The site, built for 8100 with Libby's name and logo |

The two admins are built with Libby's name.

While something answers on 8100, 8101 or 8102, neither command touches `chapelcore_test` or
`e2e/.stack/`: both stop with a message, because another run (possibly in another worktree) or a
`--ui` window is still open. Let it finish, or close it. The same applies to any port that is
"already used". If nothing of yours is open, `ss -ltnp` shows what holds it.

Start one run at a time: this is a check, not a lock. A run started while another is still preparing
the database or starting its APIs (which `pnpm contract:suite` does once for each layout) gets
through. `pnpm e2e` also builds before it checks, so a second one in the same folder has already
rebuilt `e2e/.sites/`, which the first one serves.

**Where things go.** Nothing is written into `apps/api/laravel/storage`. The API's logs and
storage, and one access-log line per request (`api-8100.log`), are in `e2e/.stack/`; the
built apps are in `e2e/.sites/`. The apps' own `.output/` folders are replaced by the last
build. All of these are ignored by git and rebuilt on every run.

**Reports and traces.** A failing test keeps a trace. Open the report:

```bash
pnpm --filter @chapelcore/e2e exec playwright show-report
```

To watch tests run, run `pnpm e2e` once first (it builds the sites and prepares the database), stop other runs, then:

```bash
pnpm --filter @chapelcore/e2e exec playwright test --ui
```

The CORS preflight test (`preflight.spec.ts`) reads an access log that every test writes, so
its two projects, `chromium-preflight` and `firefox-preflight`, run alone after the others.
Two consequences: if any other test fails, the preflight projects are skipped, and `--no-deps`
must not be combined with the full set of projects. To run only that test:

```bash
pnpm --filter @chapelcore/e2e exec playwright test --project chromium-preflight --no-deps
```

**Don't run the Laravel tests at the same time.** Both use `chapelcore_test`, and each
empties it. Run them one after the other. If MariaDB listens on another port, set
`CHAPELCORE_E2E_DB_PORT` for the command.

### 9.3 Run the contract suite

The contract suite sends real requests to a running API and checks every reply against
`openapi.json` and the schemas. It starts the APIs it needs itself (8100 or 8102, plus 8101) and runs once for each route
layout (no prefix, and prefix `api`):

```bash
pnpm contract:suite
```

It should report 8 passing tests twice. Like `pnpm e2e` it uses `chapelcore_test`, so the
same "one at a time" rule applies.

Both layouts' logs are left in `e2e/.stack/`: the access logs (`api-8100.log` for no prefix,
`api-8102.log` for prefix `api`, `api-8101.log` for both) and, in `storage/logs/`, the API's own
daily log, which holds both layouts' lines. The next run removes them.

Any backend that claims the contract can run the same
suite: see [the contract README](../../libs/shared/contract/README.md#running-the-contract-suite).

### 9.4 In CI

The `e2e` job runs `pnpm e2e`, all 218 tests, the screenshot comparisons included. When a test
fails it uploads the Playwright report, the traces and the API's logs as an artifact named
`e2e-results` (kept 14 days; open it from the run's summary page). For a failed comparison it
holds the expected, actual and difference pictures. The `contract` job runs
`pnpm contract:suite` and, when it fails, uploads the APIs' logs as `contract-results`.

### 9.5 The screenshot comparisons

`e2e/tests/visual.spec.ts` compares eight full-page pictures, taken in Chromium, with the
approved ones in `e2e/tests/visual.spec.ts-snapshots/`, each in light and dark:

| Pictures | Page | Window |
|---|---|---|
| `design-*` | The site's `/design` | 1280 × 800 |
| `admin-*` | The admin's status page with all systems OK | 1280 × 800 |
| `admin-phone-*` | The same | 390 × 844 |
| `coming-soon-*` | The coming-soon page of the site built with the logo | 1280 × 800 |

Before each picture the test writes fixed text over the version and the API's address and removes
the release codename, so a new release changes none of them. A comparison fails when the picture's size
changed, or when more than 10 pixels differ by more than the tolerance in `e2e/playwright.config.ts`.
Not pictured: hover and focus, the open phone menu, the admin's warning and error states, the switch
set to Light or Dark, and the public pages at phone width.

The pictures are made and compared on CI's runners (`ubuntu-24.04`), because another machine draws
text slightly differently. So `pnpm e2e` skips these tests outside CI. With `CHAPELCORE_VISUAL=1`
set they run, and may fail for that reason alone. Never commit pictures made on your own machine:
they have the same names as CI's.

### 9.6 Changing the look on purpose

A change that shows in a picture fails the `e2e` job until the pictures are made again on the same
branch. A change to a color token or to the palette changes both `/design` pictures at least,
because that page prints each token's palette step and each approved pair's contrast ratio.

A pull request doesn't have to be up to date with its target to merge, so two that each pass can
leave `dev` matching neither set of pictures. When another change of look has landed since yours,
merge `dev` again and make the pictures again; if `dev` is already failing, fix it with a pull
request of new pictures.

The manual workflow `visual-baselines.yml` makes the pictures. It changes nothing in the
repository. These commands use the GitHub CLI (`gh`), signed in; the workflow can also be started
on the Actions tab (**Visual baselines → Run workflow**).

1. Merge the pull request's target branch into your branch and push, so the pictures match what is
   tested. Write it in place of `<target>`. It is usually `dev`; for a hotfix it is `main`, and for
   merging a hotfix back it is `staging` or `dev`. Never merge `dev` into a branch bound for `main`
   or `staging`: it would carry unreleased work with it.

   ```bash
   git fetch origin && git merge origin/<target> && git push
   ```

   If the merge stops on a picture (both branches made it again), take the target branch's file
   with `git checkout --theirs -- <file>`, `git add` it, commit the merge and push. The workflow
   takes it again if it doesn't match. A pull request with a conflict gets no CI run.
2. The workflow takes a picture again only when it no longer matches or is missing; one that is
   still within the tolerance is kept. To have a picture made from scratch, delete it, commit and
   push before going on.
3. Start the workflow on your branch:

   ```bash
   gh workflow run visual-baselines.yml --ref "$(git branch --show-current)"
   ```

4. Find the run. Repeat until `conclusion` is `success` and `headSha` is your latest commit
   (`git rev-parse HEAD`); a new run can take a few seconds to be listed. `databaseId` is the run
   ID. Every run's artifact has the same name, so download by run ID.

   ```bash
   gh run list --workflow visual-baselines.yml --branch "$(git branch --show-current)" --limit 1 --json databaseId,status,conclusion,headSha
   ```

5. Download that run's pictures into a new folder outside the repository. The artifact is kept for
   14 days.

   ```bash
   gh run download <run-id> --name visual-baselines --dir ~/visual-baselines-<run-id>
   ```

6. Copy them over the old ones and see which changed:

   ```bash
   cp ~/visual-baselines-<run-id>/*.png e2e/tests/visual.spec.ts-snapshots/ && git status --short e2e/tests/visual.spec.ts-snapshots/
   ```

   Look at each changed or new picture: it must show what you meant to change and nothing else. If
   nothing is listed, the approved pictures still match and there is nothing to commit.

   A shot, one entry of `SHOTS` in `visual.spec.ts`, makes a light and a dark picture. If you
   removed or renamed one, delete its old pictures yourself; nothing else removes them. Adding or
   removing one also changes the counts in §9.2 and §9.4, the table in §9.5 and what Libby's
   [NOTICE.md](../../libs/shared/theme/libby/logo/NOTICE.md) says about the pictures.
7. Commit and push. The `e2e` job compares with the new pictures.

   ```bash
   git add e2e/tests/visual.spec.ts-snapshots && git commit -m "test(e2e): update the screenshots" && git push
   ```

If the workflow fails, it hands over no pictures. It uploads the report, the traces and the API's
logs as `visual-baselines-failure`. A failure in the step "A second run on this machine matches
the pictures" means a page doesn't draw the same way twice.

### 9.7 A Playwright update fails the visual check

A new Playwright brings a new Chromium, and a new CI runner image can change how text is drawn, so
a pull request that changes no look can fail the comparisons. Dependabot sends `@playwright/test`
in a pull request of its own.

1. In the `e2e` job's log, check that only tests in `visual.spec.ts` failed. The preflight tests
   then don't run (§9.2).
2. Download the run's report into a new folder and open it. The run ID is the number after
   `/runs/` in the check's link.

   ```bash
   gh run download <run-id> --name e2e-results --dir ~/e2e-results-<run-id>
   ```

   ```bash
   pnpm --filter @chapelcore/e2e exec playwright show-report ~/e2e-results-<run-id>/playwright-report
   ```

3. Compare the expected, actual and difference pictures of each failed test:
   - **Rendering noise:** the differences sit on the edges of letters and lines; the layout, the
     colors and the words are the same.
   - **A real change:** an area has another color, something moved, appeared or disappeared, or the
     page's height changed. Don't make new pictures; find out what changed the page.
4. If it is noise, get onto the pull request's branch. For a Dependabot pull request, first merge
   any other open npm Dependabot pull request (they share `pnpm-lock.yaml`), then comment
   `@dependabot rebase` on this one, wait until it shows the rebased commit, and switch to its
   branch.
5. For a Playwright update, check there that the lockfile has one `playwright-core` version. This
   must print one line; if it prints two, run `pnpm install` and then
   `pnpm why -r playwright-core` to find what brings the second, before making pictures.

   ```bash
   grep -o '^  playwright-core@[0-9.]*' pnpm-lock.yaml | sort -u
   ```

6. Make the pictures again (§9.6). On a Dependabot pull request, add the pictures last: once you
   push a commit, Dependabot stops rebasing the pull request, and `@dependabot recreate` would drop
   your commit.

A new runner image affects every pull request, and promotion pull requests (`dev` → `staging` →
`main`) can't carry a commit of their own. Make the pictures once, in a pull request of their own
into `dev`, then merge `dev` into each open feature branch; `staging` and `main` get the pictures by
promotion. While an image rolls out, two runs can use different versions (each run's "Set up job"
log names its own): if new pictures still fail, run the `e2e` job again.

A hotfix takes its pictures on its own branch. Merging it back into `staging` and `dev` can conflict
on the pictures or leave them wrong for that branch: merge it on a branch cut from the target, and
make the pictures again there if they fail (§9.6).

After pulling a Playwright update, install the browsers again before `pnpm e2e` (§9.1).

---

## 10. The component library (`libs/ts/vue/ui`)

The npm package `@chapelcore/vue-ui`: Vue 3 components and composables with no Nuxt imports,
shipped as `.vue` and `.ts` source with no build step. It holds `CcButton`, `CcBadge`, `CcCard`,
`CcScripture`, `CcField`, `CcContainer`, `CcSection`, `CcSchemeSwitch` and `useColorScheme()`;
[phase-2.md §6.3](../plans/phase-2.md) lists their props and behavior, and each file's header says
how to use it. A component puts a `cc-` class on its element and has no styles of its own: the look
is in the theme's [`css/`](../../libs/shared/theme/README.md).

### 10.1 Tests and checks

From your ChapelCore folder; none needs the API or MariaDB:

```bash
pnpm --filter @chapelcore/vue-ui test
```

It should end with 129 passing tests. ESLint and the type check must report no errors:

```bash
pnpm --filter @chapelcore/vue-ui lint
```

```bash
pnpm --filter @chapelcore/vue-ui type-check
```

The stylesheets have their own test, which runs with the repository's scripts:

```bash
pnpm test:scripts
```

### 10.2 Use it in an app

1. In the app's `package.json`, add `"@chapelcore/vue-ui": "workspace:*"` to `dependencies`, then
   run `pnpm install`.
2. In `nuxt.config.ts`, have the app compile the source: `build: { transpile: ['@chapelcore/vue-ui'] }`.
3. Import what you use, by file; nothing is auto-imported:

```ts
import CcButton from '@chapelcore/vue-ui/components/CcButton.vue';
import { useColorScheme } from '@chapelcore/vue-ui/composables/useColorScheme';
```

`const { scheme } = useColorScheme();`, called in a component's setup, gives the choice (`system`,
`light` or `dark`); setting `scheme.value` saves it and applies it. `CcSchemeSwitch` already does
both.

A themed page also loads, from `@chapelcore/theme` (a dependency to add the same way), the theme's
`libby/tokens.css` and `libby/fonts.css`, and then `css/base.css` and `css/components.css`
(`css` in the app's `nuxt.config.ts`). Both apps load them and have the library.

### 10.3 Add a component

1. `libs/ts/vue/ui/src/components/CcName.vue`: a header comment, `<script setup lang="ts">`, and a
   template whose element has the class `cc-name`. Import from `vue` and from this package only,
   never from Nuxt, and use no Node APIs: the type check fails on both, and on a component the
   template didn't import.
2. Its styles go in `libs/shared/theme/css/components.css`, with `var(--theme-…)` values for every
   color. In `scripts/theme-css.test.mjs`, add its classes to the list of styled classes, and each
   rule that sets `color` or `background` to the list of colored rules; write `background`, because
   the test refuses `background-color`. End every `:hover` selector with
   `:where(:not(:disabled, [aria-disabled='true']))`, as the button's do, and list it in the test
   without that ending. A component's rules set no `outline`, `overflow`, `clip` or `contain`, which
   could hide the focus ring.
3. `libs/ts/vue/ui/test/CcName.test.ts`: mount it with `@vue/test-utils`, as `CcBadge.test.ts` does.
   Write the tests first and see them fail.
4. Run the commands in §10.1. Then `git add` the new files, because the color check reads only files
   git tracks, and run `pnpm check:colors` and `pnpm format:check`.

A component that `/design` shows changes that page's screenshots when it is added or restyled
(§9.6).

A composable goes in `src/composables/` and is imported the same way, without the `.ts`. It must not
touch `window` while a page is prerendered (`useColorScheme.server.test.ts` shows the test).
