# Changelog

All notable changes to ChapelCore are documented here.
Follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) format,
and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Every PR that changes behavior, schema, commands, or environment variables adds
its entry to `## [Unreleased]` under one of Added / Changed / Fixed / Removed.

---

## [Unreleased]

### Added
- **Visual test** (iteration 2.6): in CI, the end-to-end tests compare eight full-page screenshots, taken
  in Chromium, with the approved ones in `e2e/tests/visual.spec.ts-snapshots/`: `/design`, the admin's status
  page (at desktop and phone width) and the coming-soon page with Libby's seal, each light and dark. A local
  `pnpm e2e` skips them unless `CHAPELCORE_VISUAL=1`. A manual workflow, `visual-baselines.yml`, takes new
  screenshots on CI's runners and uploads them, changing nothing in the repository. Dependabot updates
  `@playwright/test` in a pull request of its own
- **Admin shell** (iteration 2.5): the admin wears Libby's theme and fonts and has a skip link (the first
  Tab stop), a top bar with the church's name and the System / Light / Dark switch, and a navigation named
  "Admin" with one entry, Status, which on narrow screens is behind a "Menu" button. A stored Light or Dark
  choice is applied before the page is first drawn. Its tab and home-screen icons and web manifest are
  ChapelCore's graphite ones, and each font family's license text is under `/admin/licenses/fonts/`;
  `pnpm deploy:check` requires the license texts and the SVG, ICO, Apple touch and manifest files
- **Public site in Libby's theme** (iteration 2.5): the coming-soon page has Libby's colors and fonts and
  follows the system's light or dark setting. A build with `CHAPELCORE_SITE_LOGO=libby` also shows the
  church's seal above the name and has Libby's icons and web manifest; a build without it holds none of the
  artwork. Each font family's license text is under `/licenses/fonts/`, which `pnpm deploy:check` requires
  in a release that has the site
- **Logo setting** (iteration 2.5): the build setting `CHAPELCORE_SITE_LOGO`, `libby` or empty (the
  default). The release build and the site's build stop on any other value, and on `libby` with a site name
  other than "Libby Church of the Nazarene". The admin now takes `CHAPELCORE_SITE_NAME` too, and the release
  build always sets both settings, empty when not given, so an app's `.env` can't add one to a release. The deploy
  workflow sets both settings to Libby's for test and production, and CI builds its release archive with
  them
- **Accessibility tests** (iteration 2.5): the end-to-end tests run axe (`@axe-core/playwright` 4.14.1, a
  new development dependency) on the admin, the coming-soon page and `/design`, in Chromium and Firefox,
  light and dark, and check focus rings, the skip link, the menu and which logo shows. The test stack also
  builds the site with Libby's name and logo, on port 3103
- **Design page** (iteration 2.5): the public site's `/design` shows the palette, every color token, the
  contrast of every approved pair, the fonts and every component of the library, with the System / Light /
  Dark switch. A build with `CHAPELCORE_SITE_LOGO=libby` also shows each logo file on a background of its
  own. The page is `noindex`, and `pnpm deploy:check` requires it in a release that has the site
- **Version badge** (iteration 2.5): the admin's top bar shows ChapelCore's symbol, name and version (the
  one in `version.json`) in the graphite brand's colors and Atkinson Hyperlegible Next; below 64rem it shows
  the symbol and the number, and screen readers still read the name
- **Theme package** (`libs/shared/theme`, iteration 2.2): Libby's theme as data in `libby/tokens.json`: the
  palette, the semantic color tokens (each with a role and a light and a dark value; text and ui tokens also have an
  `on` list of the backgrounds they are approved on), fonts, type scale, spacing, corner radii, shadows and motion. Its README explains
  the file, the generated files and the rules for using the tokens
- **Contrast check** (`scripts/check-contrast.mjs`, `pnpm check:contrast`, iteration 2.2): computes the WCAG 2.x
  contrast of every approved pair in light and dark mode (text 4.5:1, ui 3:1) for every theme and every brand
  kit, and fails on a pair below its minimum, a missing role, an empty `on` list or one that lists a
  non-background token or the same token twice, a value that isn't an opaque palette reference, or a
  brand-kit value that isn't an opaque `#rrggbb`
- **Theme build** (`scripts/build-theme.mjs`, `pnpm theme:build`, iteration 2.2): writes each theme's
  `tokens.css` (light colors in `:root`, dark colors by system setting or `data-theme`, and every other value),
  `pairs.json` and `swatches.css` from its `tokens.json`; `--check` changes nothing and fails when a file is
  missing or out of date or a theme breaks a rule. Nothing is written when any theme breaks a rule
- **Self-hosted fonts** (`libs/shared/fonts`, iteration 2.3): Cinzel 2.000, Lora 3.021, DM Sans 4.004 and
  Atkinson Hyperlegible Next 2.001, the projects' own files, unmodified, each family with its SIL Open
  Font License 1.1 text; `SOURCES.md` lists every file's source and SHA-256, and `.gitattributes` keeps
  them byte for byte. `@chapelcore/theme/libby/fonts.css` declares Cinzel, Lora and DM Sans
- **Font check** (`scripts/check-fonts.mjs`, `pnpm check:fonts`, iteration 2.3): fails when a font file is
  not listed, is missing or differs from its checksum, a family has no `OFL.txt`, an `@font-face` under
  `apps/` or `libs/` loads anything but a listed font, or any code there names Google Fonts' servers
- **Libby's logos** (`libs/shared/theme/libby/logo`, iteration 2.3): the seal, the plain seal and the mark
  as SVG, each in color, color for dark backgrounds, gray and white, with `NOTICE.md` (the Church of the
  Nazarene's trademarks and the artwork's terms); exported as `@chapelcore/theme/libby/logo/*`
- **Libby's icons** (`logo/icons/`, iteration 2.3): `favicon.svg` and `favicon.ico` from the simplified
  plain seal, `apple-touch-icon.png`, `icon-192.png` and `icon-512.png` from the full seal, and
  `site.webmanifest`
- **Component library** (`libs/ts/vue/ui`, `@chapelcore/vue-ui`, iteration 2.4): Vue components shipped as
  source with no build step and no Nuxt imports: `CcButton`, `CcBadge`, `CcCard`, `CcScripture`, `CcField`,
  `CcContainer`, `CcSection` and `CcSchemeSwitch` (System / Light / Dark), and the `useColorScheme()`
  composable, which remembers the choice in `localStorage` under `chapelcore-color-scheme` and sets
  `data-theme` on `<html>`. It has its own `lint`, `type-check` and `test` tasks
- **Shared stylesheets** (`libs/shared/theme/css/`, iteration 2.4): `base.css` (element defaults) and
  `components.css` (the `cc-` classes), from semantic tokens only, exported as
  `@chapelcore/theme/css/base.css` and `@chapelcore/theme/css/components.css`
- **Corner radius `--theme-radius-2xl`** (1rem) in Libby's theme (iteration 2.4)
- **Stylesheet test** (`scripts/theme-css.test.mjs`, part of `pnpm test:scripts`, iteration 2.4): checks that
  each text color in the two stylesheets sits on a background Libby's theme approves for it, and that rules
  pages rely on (underlined links, the focus ring, the disabled look) are there
- Development dependencies, for the component library: `@vitejs/plugin-vue` 6.1.2, `eslint-plugin-vue`
  10.14.0 and `vue-eslint-parser` 10.5.1

### Changed
- **Color check** (iteration 2.5): the browser's system colors (`Canvas`, `CanvasText`, …) fail like any
  other color, and `calc()`'s `+`, `-` and `*` operators pass in a property that takes a color
- **Build cache** (iteration 2.5): the apps' `build` task also depends on `libs/shared/fonts/`, the graphite
  brand kit and `CHAPELCORE_SITE_LOGO`, and the site's build is never restored from Turborepo's cache
- **Theme package** (iteration 2.5): `@chapelcore/theme` also exports `libby/tokens.json`
- **Featured cards** (iteration 2.5): the header band and the gold top border follow the card's rounded
  corners
- **Admin status page** (iteration 2.5): laid out in three cards, with each status word in a colored badge
  (a check that is down uses the badge's new `danger` tone), the component library's buttons and the error
  notice on `danger-bg`. Its words and behavior are the same; "Check again" is now in the status card, above
  the versions. The ✓ and ✕ marks are drawn in CSS, since DM Sans has neither
- **CLAUDE.md step 8 and "Design system"** (iteration 2.2): the theme and its checks replace the
  system-color rule and the archive path
- **Color check and `contrast` CI job** (`scripts/check-colors.mjs`, iteration 2.2): the check no longer only
  allows system colors. It reads each theme's roles and token names and fails when a color doesn't come from
  the theme, or a token is used in a property that doesn't take its role (text tokens in `color`, background
  tokens in `background`, text, ui or decorative tokens in borders, text or ui tokens in `outline`, and so on).
  It also fails on `--chapelcore-*` outside `VersionBadge.vue`, the swatch classes outside `/design`, declaring
  `--theme-*` properties, `opacity` outside `@keyframes` and disabled rules, and filters, blending and the
  other `*-opacity` properties outside disabled rules, except for the values that change nothing
  (`opacity: 1`, `filter: none`, `mix-blend-mode: normal` and their kin), which pass in any CSS text. It scans the apps, `libs/ts/vue/ui`
  and the theme's hand-written files. The `contrast` job now runs four steps:
  `build-theme.mjs --check`, `check-contrast.mjs`, `check-colors.mjs` and `check-fonts.mjs` (from 2.3)
- Laravel API: `laravel/framework` 13.46.0 → 13.48.0, with minor and patch updates of other packages Laravel
  depends on, in `composer.lock`
- Admin and site: Vue 3.5.46 → 3.5.48
- Admin and site lint: the rules of `typescript-eslint`'s strict set run on the workspace's own
  plugin, not on the copy `@nuxt/eslint` brings, which can be older and miss a newer rule

### Removed
- `docs/libby-logo-v3.svg` and `docs/inkscape-logo-instructions.md`, replaced by the logos in
  `libs/shared/theme/libby/logo/`

### Fixed
- CI: the failure artifacts of the `contract` and `e2e` jobs include `e2e/.stack/`, where the test APIs
  write their logs. It is a hidden folder, which the upload step leaves out unless it includes hidden files
- Security updates for nine npm advisories in build, test and development tools:
  - `ws` 8.23.4, used by the Nuxt DevTools development server (GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr,
    GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525)
  - `js-yaml` 4.3.3, used to generate the TypeScript core's types and the ESLint settings types
    (GHSA-2xrw-5p2q-h55j)
  - `glob` 15.0.20 under Vue Test Utils' HTML formatter and Nitro's file tracer, by pnpm override
    (GHSA-c2rc-mfgr-7g6v, GHSA-hp5p-9wvv-f553, GHSA-ph72-6qx5-m2gq, GHSA-w4g8-mp59-hhc3)
- Security updates for 30 advisories:
  - Laravel API: `egulias/email-validator` 4.0.7 (SMTP command injection, GHSA-gqww-hx7q-rvqm; high CPU use on
    long domain labels, GHSA-8fc8-4g95-gg3h), `league/commonmark` 2.12.0 (unlimited fetching by the Embed
    extension, which now embeds 20 URLs per document by default, GHSA-5gh6-chcf-gvwv), `nesbot/carbon` 3.17.0
    (slow parsing of long dates and intervals, GHSA-5cvh-686p-h46c and GHSA-3hfg-7jjg-93f8) and `nette/utils`
    4.1.7 (slow transliteration of long text, GHSA-hccp-p4jh-xqp3)
  - Admin and site: `node-forge` 1.5.0, for certificate and encryption handling advisories
    (GHSA-9qhm-wq3j-j774, GHSA-q5xr-2c22-5qfr, GHSA-v27q-xm59-5w47, GHSA-j9p8-jr9h-jf4f, GHSA-4f24-j528-49r3,
    GHSA-8vcw-c7rf-mfwq, GHSA-cr65-7wx4-q5vw, GHSA-4f2g-8g52-xpr2, GHSA-m29p-c7xq-xwj3, GHSA-3749-gxg9-4qm7,
    GHSA-fx9c-v7fv-x2gr, GHSA-x728-49rf-gm68). It is used only by the development server
  - Build and test tools: `tar` 8.2.3 (GHSA-2h56-6pjq-xv8m, GHSA-4fq2-59rh-c7cw, GHSA-5vw7-xqq4-x9hg,
    GHSA-8282-h5g3-523j, GHSA-844h-fxvq-x544, GHSA-9pfw-68pj-348w, GHSA-hjrx-998g-jwmr, GHSA-p4w4-63wp-74wq,
    GHSA-q375-c72j-q2hj, GHSA-q6pp-gp3x-fc7h, GHSA-qxp6-2fh7-hvwj) and `minimatch` 11.0.25
    (GHSA-p9q2-3w37-w9wr), with `brace-expansion` 5.1.6 and `@isaacs/nonrecursive-glob-match` 1.1.14, which it
    needs. The exact versions in the `pnpm-workspace.yaml` overrides moved with them
- `pnpm contract:suite` keeps the logs of both route layouts in `e2e/.stack/`; preparing the second
  layout no longer removes the first one's
- `pnpm e2e` and `pnpm contract:suite` stop with a message, leaving `chapelcore_test` and
  `e2e/.stack/` as they are, while a test API port (8100 to 8102) is in use. Before, a second run
  emptied the first one's database and only then failed on the port

## [0.1.0] — 2026-12-23

The first release of ChapelCore as Nuxt + Laravel (Phase 1, Foundation): an API that reports its
health, an admin status page that reads it, and a pipeline that tests, deploys and rolls back. Test
runs at `https://test.libbynaz.org`; production runs the API at `https://api.libbynaz.org` and the
admin at `https://libbynaz.org/admin`, while the old site at `https://libbynaz.org/` is unchanged.

### Added
- **Production** (iteration 1.10): `https://api.libbynaz.org`, and the admin at
  `https://libbynaz.org/admin` and `https://www.libbynaz.org/admin` through the link
  `public_html/admin`, with `X-Robots-Tag: noindex`. A merge to `main` deploys it after the
  owner's Approve. Production's API allows both site origins (`https://libbynaz.org` and
  `https://www.libbynaz.org`) for CORS, and its heartbeat runs from cron every 5 minutes
- **Release runbook and setup articles** (`docs/runbooks/release.md`, `docs/help/setup/`, iteration 1.9): the
  release runbook covers how a push becomes a release, what each failure leaves and does, re-running after a
  deploy got past `prepare` ("Re-run all jobs", never "Re-run failed jobs"), the deploy lock, the `shared/.env`
  template, what to do when the doctor or a migration fails, and the manual deploy and rollback. Nine step-by-step
  articles (PHP 8.5, SSH, Let's Encrypt certificates, an API subdomain, the database, a deploy SSH key, the cron
  job, the doctor, finding an error by its reference code) plus an index
- **Deploy workflow** (`.github/workflows/deploy.yml`, iteration 1.9): a push to `staging` deploys test and a
  push to `main` deploys production (after approval); a branch run by hand deploys only from those two. A
  build job with no secrets makes the release archive; a deploy job with the environment's SSH secrets uploads
  it, runs `server.sh prepare` and `switch`, waits until `/health` reports the new release id, verifies the
  frontends, and switches back to the previous release when a later step fails or the run is canceled. It
  needs five environment secrets (`DEPLOY_SSH_HOST`, `_PORT`, `_USER`, `_KEY`, `_KNOWN_HOSTS`) and no variables
- **Deploy check** (`scripts/deploy/check-deploy.mjs`, iteration 1.9): what the deploy job runs from outside the
  server after the switch, with `CHAPELCORE_API_BASE` and `CHAPELCORE_SITE_URL`. `poll <id>` waits (every 5
  seconds, up to 3 minutes) until `{apiBase}/health` answers 200 with that release id; `poll-gone <id>` waits
  until an answer no longer reports it; `verify <id> --env test|production` lists everything wrong: the
  frontends' `RELEASE` files, the admin's `apiBase`, CORS (the site origin allowed, `https://example.com` not
  allowed back),
  any cookie, the `.well-known` check file, `noindex` on test, and the old site on production. It exits 0 when
  everything passes, 1 when a check fails and 2 for a wrong call
- **Server deploy scripts** (`scripts/deploy/server.sh`, `rollback.sh`, iteration 1.9): the host-side steps of
  a deploy. `server.sh prepare <env> <id>` takes a lock, unpacks the archive into `releases/<id>`, links
  `shared/` (`.env`, `storage`, `.well-known`), runs `chapelcore:doctor` and then `migrate --force` from the
  new release, and removes the release if either fails; `switch` prints the release `current` points at and
  moves `current` in one rename, only to a prepared release, and records the release it replaced in the lock; `finish` keeps the newest 5 releases (and the one the switch replaced) and frees
  the lock. `rollback.sh` points `current` back at the release a deploy replaced. `pnpm deploy:build` now also
  writes a copy of `server.sh` next to the archive and lists both in `checksums.sha256`, and CI checks the
  checksums
- **Release build** (`scripts/deploy/build-release.mjs`, iteration 1.9): `pnpm deploy:build --env test|production`
  builds the archive a deploy uploads, `dist/deploy/<id>.tar.gz`, with `checksums.sha256`. It holds the tracked
  files of the API installed without dev packages (the core copied in place of Composer's link), the admin, the
  site when `CHAPELCORE_DEPLOY_WEB=true`, `version.json` and a `RELEASE` file with the release id, and no tests,
  `.env` files, `storage/` or symbolic links. Folders are 755 and files 644 (`artisan` 755). On test, and in every
  environment's admin, `X-Robots-Tag: noindex` is set, and test's site and API get a `robots.txt` that disallows
  everything. The build refuses a working tree with uncommitted changes (in the apps, libs, `version.json` or `server.sh`). `pnpm deploy:check <archive>` checks the
  result (contents, modes, no dev packages, `artisan --version`, the core loading), and CI's `contract` job
  builds and checks one on every PR
- **`release` in `/health`** (DOMAIN-MODEL 0.5, iteration 1.9): `data.release` is the id in
  the `RELEASE` file next to `version.json`, or `null` when there is no such file or it is empty (a working
  copy), so a deploy can tell the release that answers from the one it replaced. The new
  `ReleaseId` type is 1 to 64 ASCII letters, digits, `.`, `_` or `-`; a `RELEASE` file holding
  anything else, or larger than 256 bytes, makes `/health` answer 500 `INTERNAL_ERROR`. `/RELEASE` is not tracked by git.
  The model version is now 0.5
- **End-to-end tests** (`e2e/`, `@chapelcore/e2e`, iteration 1.8): Playwright 1.65.1 drives
  Chromium and Firefox against the built admin and site, a real Laravel API and a real MariaDB
  (`chapelcore_test`): the admin's status page (healthy, and with the database port closed),
  error reporting with its CORS preflight, and the site with JavaScript off and
  on. `pnpm e2e` builds, prepares and runs everything on ports 8100–8101 and 3100–3102 (the contract suite adds 8102);
  nothing touches your own dev servers or `apps/api/laravel/storage`. 24 tests; CI's `e2e`
  job runs them and keeps the report and logs when one fails
- **Contract suite** (`libs/shared/contract/suite/`): sends real requests to a running API and
  checks each reply against `openapi.json` and the schemas, including that every declared
  status was seen. Any backend that claims the contract can run it
  (`CHAPELCORE_CONTRACT_API_BASE`, `CHAPELCORE_CONTRACT_API_BASE_DOWN`). `pnpm contract:suite`
  runs it on both route layouts (no prefix, prefix `api`); CI's `contract` job runs it.
  Contract self-tests: 288 TypeScript, 276 PHP
- Development runbook §9: installing the browsers, running the tests, reports and traces
- **ChapelCore project brand** (`libs/shared/brand/`, PLAN D21): the graphite kit (main) and the
  keystone and rose alternatives, each with logos, icons, social images, `--chapelcore-*` color
  and font tokens, and a brand sheet. Reference files only; the apps use them from Phase 2.
  Prettier skips them (generated files). A root `README.md` shows the logo, the tagline and the
  project's status
- **Admin and site placeholders** (`apps/admin/nuxt`, `apps/web/nuxt`, iteration 1.7): two
  Nuxt 4.6.4 apps (Vue 3.5.45), both built to static files by `nuxt generate`. The admin
  (`@chapelcore/admin`, browser-only, under `/admin/`) shows the API's health and the
  version: "All systems OK", each problem with its advice, or "Can't reach the API". The
  site (`@chapelcore/web`) is a prerendered coming-soon page with the church's name and the
  version, readable without JavaScript. Both report unexpected browser errors to the API
  and have an error page with the reference code; the admin also shows a notice and has a
  "Test error reporting" button. Build settings are environment variables
  (`CHAPELCORE_API_BASE`, and the site's `CHAPELCORE_SITE_NAME`): `nuxt generate` stops
  without an API address, and both apps stop when a Nuxt `NUXT_PUBLIC_*` or `NUXT_APP_*`
  variable would replace a setting unchecked (`nuxt dev`'s own `NUXT_APP_SECRET_GENERATED`
  is allowed, so its config reloads work). Both set `color-scheme: light dark`, so the
  browser shows them in dark mode when the system is dark. 106 admin and 39 site tests
  (Vitest with `@nuxt/test-utils` 4.4.0 and jsdom 31.0.1); ESLint with `@nuxt/eslint`
  1.17.0
- TypeScript core: `createErrorReporter()`, which both apps use: at most 5 reports per page
  load, each error once, and an outcome for each (sent with its reference code, not sent,
  or over the limit). 235 tests
- `pnpm check:colors` (`scripts/check-colors.mjs`): fails when the apps use a color of
  their own instead of the allowed system colors. CI's `contrast` job runs it until
  Phase 2's contrast gate replaces it
- CI: `test-js` also builds every package (`pnpm build`); `pnpm check:pins` also checks
  pnpm's `allowBuilds` and `overrides`
- pnpm settings: `allowBuilds` (esbuild's install script is denied) and three exact
  `overrides` for advisories in build- and test-only packages (`minimatch` 11.0.9 for
  `readdir-glob` and `editorconfig`, `glob` 14.0.6 for `js-beautify`)
- Turborepo: `build` passes `CHAPELCORE_API_BASE` and `CHAPELCORE_SITE_NAME` through and
  runs again when an app's `.env` or `version.json` changes; `lint`, `type-check`, `test` and
  `dev` build the TypeScript core first
- `docs/runbooks/development.md` §8: the apps (building the core first, the local CORS
  origins, `.env`, the dev servers, tests and the static build)
- **TypeScript core** (`libs/ts/native/core`, iteration 1.6): the npm package
  `@chapelcore/core`, plain TypeScript (strict, ESM) with no framework and no run-time
  dependencies, built to `dist/` by `tsc`. Read-only types generated from every contract
  schema by `json-schema-to-typescript` 16.0.0 (`generate`; a test fails when they drift,
  and every valid fixture is type-checked against its type); `ApiClient` with
  `getHealth()` and `reportClientError()`, which never throw and answer with a
  `FetchResult` or `SendResult` (a 10 s timeout that also covers the body, a 503 health
  reply is data, the reference code from `meta` or `X-Request-Id`, reports sent with
  `keepalive` and no cookies); `redactText()`, `redactPath()` and `redactContext()`
  (passes all 33 shared cases); `clientErrorReport()`, which builds, redacts and trims a
  report to 8 KB in the DOMAIN-MODEL §5.8 order, or returns `null`. 203 tests, the API
  client's against a real local HTTP server
- Linting: a root `eslint.config.mjs` (ESLint 10.15.0, `@eslint/js` 10.0.1,
  typescript-eslint 8.73.0, strict and type-aware). CI's `lint` job now lints the
  TypeScript core and the contract's TypeScript tests; `type-check`, `test` and `build`
  cover the core
- `docs/runbooks/development.md` §7: the TypeScript core's tests, checks, build and
  regenerating its types
- **Laravel API** (`apps/api/laravel`, iteration 1.5): Laravel 13.42.0 from the official
  template, trimmed to an API, as a thin adapter over the PHP core. `GET /health` (503
  with the same body when `down`) with database, heartbeat-file and storage probes;
  `POST /diagnostics/client-errors` (202, logged on `diagnostics.client`, 10 per minute
  per client IP on the database cache store); every response carries an `X-Request-Id`
  reference code, and every error is our JSON `ErrorEnvelope`, never a stack trace or HTML,
  even with debug on. Logging goes through the core's `JsonLogger` as Laravel's default
  channel. The MariaDB connection is forced to `utf8mb4`. Both API layouts (D16) from one
  build. Commands `chapelcore:heartbeat` and `chapelcore:doctor` (the nine Phase 1 checks
  with Laravel adapters; exit 1 when any is `down`). Locked to Symfony 8.1.11, which fixes
  six advisories published 2026-11-04; Laravel 13.42.0 includes the fix for
  CVE-2026-128083 (2026-11-13). 123 tests against a real MariaDB, PHPStan at max
  level with Larastan
- New settings (`apps/api/laravel/.env.example`): `CHAPELCORE_API_PREFIX`,
  `CHAPELCORE_VERSION_PATH`, `CHAPELCORE_CORS_ORIGINS`, `CHAPELCORE_TRUSTED_PROXIES`,
  `CHAPELCORE_ENV`, `CHAPELCORE_TLS_HOSTS`; `CACHE_STORE=database`
- CI: the Laravel app's Pint check (`lint`), PHPStan with Larastan (`static-analysis`),
  tests on PHP 8.5 and 8.4 against a `mariadb:11.4.13` service (`test-php`) and
  `composer audit` (`audit`); Dependabot updates for its Composer packages
- `pnpm check:pins` also requires every Docker image in a workflow to be pinned to an exact
  version and its digest
- `docs/runbooks/development.md`: install steps for PHP 8.5, MariaDB 11.4 and Composer
  2.10.3, getting the code, and fnm (§2.1–2.3, verified by a fresh Ubuntu 24.04 install
  on 2026-11-16); §6, the Laravel API: the local databases,
  `.env`, first migration, running the API, the doctor and the app's tests
- **PHP core** (`libs/php/native/core`, iteration 1.4): plain PHP 8.4+, no framework.
  The response model and the one `Serializer`; reference codes, clock and
  `VersionReader`; `HealthService` with the database, scheduler and storage probes;
  `Redactor` (passes all 33 shared cases), `ExceptionInfo`, `LogEntry`, UUID v7 ids and
  `JsonLogger` (PSR-3, one redacted JSON line per entry, daily files); `Doctor` with the
  nine Phase 1 checks; `ClientErrorReportParser` (8 KB limit, messages per field).
  Everything it serializes is checked against the contract schemas; 452 tests, PHPStan at
  max level. Adds `psr/log` 3.0.2
- Contract: `ContractValidator`, a runtime class other packages use to check JSON against
  the schemas (`opis/json-schema` moves from the contract's dev to its runtime dependencies)
- CI: the PHP core's Pint check (`lint`), PHPStan (`static-analysis`), tests
  (`test-php (8.5)` and `(8.4)`) and `composer audit` (`audit`), replacing the
  placeholders; Dependabot updates for the core's Composer packages
- **DOMAIN-MODEL 0.4** (iteration 1.4 docs): health check rules and messages, the
  doctor's nine Phase 1 checks with statuses and fixes, redaction rules, millisecond
  timestamps from producers, `(no message)` for empty exception messages
- Contract: `redaction-case` schema and 19 shared redaction cases in `redaction/`,
  checked by new self-tests in TypeScript and PHP; `openapi.json` and fixtures at model 0.4
- **Contract** (`libs/shared/contract`, iteration 1.3): 18 JSON Schemas for DOMAIN-MODEL
  0.3 (notation types, operational objects, diagnostics), 103 valid and invalid fixtures,
  and `openapi.json` (OpenAPI 3.1) for `GET /health` and `POST /diagnostics/client-errors`.
  Self-tests run in TypeScript (ajv, Vitest) and PHP (opis, PHPUnit) and must agree.
  Published inside the monorepo as `@chapelcore/contract` (npm) and `chapelcore/contract`
  (Composer)
- CI: the `contract` job runs both self-test suites; `test-php (8.5)` and `(8.4)` run the
  PHP suite; `lint` checks PHP formatting with Pint; `audit` runs `composer audit`
- Shared CI action `.github/actions/setup-php`; Dependabot updates for Composer
- `pnpm check:pins` (`scripts/check-pins.mjs`): fails CI if any dependency isn't an exact
  stable version or any GitHub Action isn't pinned to a commit SHA
- New CI (`.github/workflows/ci.yml`) with the jobs `lint`, `static-analysis`,
  `test-php (8.5)`, `test-php (8.4)`, `test-js`, `contract`, `e2e`, `contrast`, `audit`
- `.github/actions/setup-js`: shared Node + pnpm setup for CI jobs
- Dependabot version updates for npm and GitHub Actions (weekly, grouped, into `dev`,
  7-day cooldown)
- Workspace root: Node 24 (`.nvmrc`), pnpm 12.14.0, Turborepo 2.11.9, Prettier 3.9.10,
  `.editorconfig`, `.gitattributes`
- `docs/runbooks/development.md`: local setup
- `docs/plans/phase-1.md`: the detailed plan for Phase 1 (foundation)
- `docs/runbooks/hosting.md`: how the Namecheap hosting is set up (SSH, PHP 8.5, domains,
  folder layout, databases, Let's Encrypt certificates, cron)
- Hosting (no code): `test.libbynaz.org`, `api.test.libbynaz.org` and `api.libbynaz.org`
  set up; Let's Encrypt certificates via `acme.sh` on all five hostnames, renewing
  automatically (PLAN D18)
- Branding assets: `docs/libby-logo-v3.svg` and `docs/inkscape-logo-instructions.md`

### Changed
- Laravel API: Symfony 8.1 → 8.2, with minor and patch updates of other packages Laravel depends on, such as
  `monolog/monolog` 3.13.0 and `ramsey/uuid` 4.10.0, in `composer.lock`
- Admin and site: Nuxt 4.6.4 → 4.7.1 and Vue 3.5.45 → 3.5.46
- **The scheduler check accepts a heartbeat up to 10 minutes old** (it was 5), and test's cron line runs every
  5 minutes. The host's shortest cron interval is 5 minutes, so a 5-minute limit made `/health` and
  `chapelcore:doctor` report `degraded` before nearly every heartbeat. The doctor's message now says "more than
  10 minutes ago" (DOMAIN-MODEL §4)
- Node 24.15 or a later 24.x is required (`engines` in `package.json`; jsdom 31 needs it)
- Redaction of URL paths (DOMAIN-MODEL §5.8, Paths): rules 2a and 2b apply to the whole
  path, then all of rule 2 to each segment, so a long path such as
  `/admin/members/Profile-2026/edit-contact` is no longer taken for a token. The shared
  cases gain the kind `path` (five cases) and the PHP core gains `Redactor::path()`. The
  model also says how clients build a `ClientErrorReport` (`Name: message`, `(no message)`,
  `(unknown)`, blank stack lines dropped, lone surrogates replaced), that they redact
  `userAgent` too and may cap a text before redacting it
- DOMAIN-MODEL 0.4 amended (2026-11-18): new error code `BAD_REQUEST` (400) for client
  errors without a code of their own; redaction gives `[unredactable]` when a pattern
  can't be applied (never a partly redacted or empty string), rule 2g keeps all-lowercase
  and all-uppercase UUIDs whole, and new rule 2h removes a database's own error message
  (which can quote the rejected value) after its SQLSTATE and error code
- CLAUDE.md: SQL values are always bound, never typed into the SQL; PLAN Phase 3 notes on
  PostgreSQL error messages, failed queue jobs and runtime connections
- CLAUDE.md: everything is written in American English; British spellings in the docs
  corrected
- `pnpm audit` ignores GHSA-fc5q-39xc-vjpf (picomatch ReDoS), which has no fixed release
  yet; picomatch is only used by dev tools, with our own patterns. Set in
  `pnpm-workspace.yaml`, to be removed when a fix is released
- DOMAIN-MODEL 0.4 amended: clients trim a `ClientErrorReport` that is over 8 KB (stack
  lines from the end, then the message) and don't send it if it still doesn't fit; the
  server never trims
- DOMAIN-MODEL 0.4 amended: redaction rule 2b removes the password from URLs such as
  `mysql://user:password@host` (the user and host are kept); shared case `text-url-password`
- Phase 1 plan: logging uses the core's own `JsonLogger`, which Laravel uses as a log channel
- Contract fixture `doctor-check/missing-extension` now uses the doctor's real wording
  (cPanel → PHP Tweaks)
- Dependabot no longer proposes major upgrades of `@types/node` (it follows the Node
  line in `.nvmrc`) or `typescript` (TypeScript 7 is upgraded on its own)
- Contract: a `HealthCheck` whose status is `ok` must have a `null` message
- Workflow (CLAUDE.md step 4): from iteration 1.4 on, code is reviewed per checkpoint
  (one commit each, tests first)
- DOMAIN-MODEL 0.3: Phase 1 contract details (timestamp precision, reference-code format
  with hyphen, `SemVer`/`ErrorCode` types, full `LogEntry`, `ExceptionInfo`, `DoctorCheck`
  and `ClientErrorReport` tables with field limits); the contract's OpenAPI file is
  `openapi.json`
- Required status checks in the `dev`, `staging` and `main` rulesets now use the new
  CI job names (runbook P2)
- **Renamed the project ChurchOS → ChapelCore** (PLAN D19): the name "ChurchOS" collided
  with a registered US trademark and other church software. Docs, package names
  (`@chapelcore/*`, `chapelcore/*`), the session cookie name, the `chapelcore:doctor` /
  `chapelcore:heartbeat` commands, server folders, database names and deploy-key names
  updated; the repository is now `chapelcore/chapelcore`
- PHP target is **8.5** (8.4 minimum supported) in PLAN.md, CLAUDE.md and DOMAIN-MODEL.md
- DOMAIN-MODEL 0.2: error-code table, reference-code format, health HTTP status and check
  names, public-health vs doctor rule, `ClientErrorReport`
- PLAN: D14 (the doctor's details are never public) and D18 (Let's Encrypt certificates
  renewed by `acme.sh`)
- **Project restart (2026-10-07):** ChurchOS was re-planned as
  Nuxt + Laravel with plain-language core libraries, a module system, and
  test → production releases. The FastAPI + Supabase build is preserved at tag
  `archive/fastapi-0.x`. `PLAN.md` and `CLAUDE.md` rewritten;
  `docs/design/DOMAIN-MODEL.md` added. Decisions D1–D15 recorded in `PLAN.md`
  (layout, hosting, releases, auth contract, help, diagnostics, scheduler)
- `CLAUDE.md` is the single source of truth for project conventions; the roadmap from the old
  `churchos-cowork-instructions.md` is folded into `PLAN.md`

### Fixed
- Laravel API: security updates for 28 advisories in packages Laravel depends on, in `composer.lock` only:
  `symfony/error-handler`, `http-foundation`, `http-kernel`, `mailer`, `mime` and `routing` 8.2.2 (sessions,
  uploaded files, signed URIs, client IP handling behind trusted proxies, HTTP caching, route matching, email
  headers and SMTP command injection, and repeated exception logging), `guzzlehttp/guzzle` 8.8.1 (a request
  header used as the HTTP proxy) with `guzzlehttp/psr7` 3.7.0 (Guzzle requires 3.6.2 or later), and
  `league/commonmark` 2.11.1 (memory exhaustion). No other package changed. Advisories: CVE-2026-149601,
  CVE-2026-149602, CVE-2026-149603, CVE-2026-149604, CVE-2026-149605, CVE-2026-149606, CVE-2026-149607,
  CVE-2026-149608, CVE-2026-149610, CVE-2026-149617, CVE-2026-149618, CVE-2026-149619, CVE-2026-149620,
  CVE-2026-149621, CVE-2026-149622, CVE-2026-149623, CVE-2026-149628, CVE-2026-149630, CVE-2026-149636,
  CVE-2026-149646, CVE-2026-150097, CVE-2026-150267, CVE-2026-151222, CVE-2026-151726, CVE-2026-151733,
  CVE-2026-151743, PKSA-m2sm-vwsc-j9wy, PKSA-pfdn-kcbw-n4m7
- Laravel API: `laravel/framework` 13.46.0 for ten advisories (GHSA-4829-mfp9-g3rr,
  GHSA-mgcq-m6gm-6rf9, GHSA-95r9-r7qm-3h5q, GHSA-584h-q53v-xhgf, GHSA-ghf7-h74p-xxrm,
  GHSA-fm9p-5jp3-v552, GHSA-hr84-34m6-4g4j, GHSA-c7rh-m4h3-jw44, GHSA-jrc9-gpx2-4p3r,
  GHSA-w89r-9vfr-qfrm: operator injection in query helpers, `X-Forwarded-Prefix` and client IP
  handling behind trusted proxies, an open redirect check, `distinct` validation bypasses and
  denial of service, and memory exhaustion in validation messages), updated in `composer.json`
  and `composer.lock`. The same lock update brings the API's `opis/json-schema` (a test-only
  package) to 2.6.3, the version the contract requires; no other package changed
- **Tables are made with InnoDB** (`apps/api/laravel/config/database.php`): the connection's engine was the server's
  default, and the host's default is MyISAM, whose 1,000-byte key limit rejected the cache table's
  `varchar(255)` primary key in utf8mb4, so the first migration on the host failed (error 1071). A table a
  failed first `migrate` left behind has to be dropped by hand; hosting.md §6 says how
- npm dependencies: `minimatch` 11.0.10 for GHSA-3924-r96c-gp9w (a prototype key bypasses the
  cache-key weighting of minimatch's shared matcher cache), updated in `pnpm-lock.yaml` and the
  two `minimatch` overrides in `pnpm-workspace.yaml`; no other package changed
- Laravel API: `laravel/framework` 13.44.1 for CVE-2026-142610 (GHSA-c25c-x5r7-2v5m, numeric
  validation can exhaust resources with an extreme exponent), updated in `composer.json` and
  `composer.lock`; no other package changed, and Symfony stays on 8.1
- End-to-end and contract tests: `pnpm contract:suite` stops a server
  that never starts listening and no longer leaves PHP holding a port when the second API
  fails to start; the CORS preflight test moved to `preflight.spec.ts` and runs alone after
  the other tests, since it reads an access log both browsers write; the contract checker
  judges a literal `null` body instead of skipping it and counting it as seen; a failing
  scheduler heartbeat is printed; the `contract` CI job keeps the APIs' logs when it fails
  (`contract-results`); two header comments corrected
- Laravel API: `laravel/framework` 13.43.0 for CVE-2026-142611 (GHSA-cq3g-fj94-c8p3, an empty
  array key bypasses validation), updated in `composer.json` and `composer.lock`; no other
  package changed, and Symfony stays on 8.1
- npm dependencies: `cross-spawn` 7.1.2 for GHSA-ghv9-86vm-4v8m (command injection on
  Windows when spawning batch files) and `node-forge` 1.4.4 for GHSA-w73w-hhm4-q25p (RSA
  multi-prime keys read as two-prime keys), updated in `pnpm-lock.yaml`; and `tar` 8.0.4
  for GHSA-25mm-r35j-6hgm (a damaged archive hangs synchronous extraction), through a new
  `overrides` entry for `@mapbox/node-pre-gyp`, since no release of it accepts tar 8 yet.
  All are build and dev-server tools only
- Laravel API dependencies: `symfony/http-kernel` 8.1.13, `symfony/routing` 8.1.12 and
  `symfony/mailer` 8.1.12 (with `http-foundation` 8.1.13 and `mime` and `var-dumper` 8.1.12),
  for CVE-2026-133743 (forwarded headers changing `asset()` and `absolute_url()` URLs),
  CVE-2026-133746 and CVE-2026-133754 (`UrlGenerator` URLs to another host), and
  CVE-2026-133751 and CVE-2026-133755 (STARTTLS bypass and injected replies in the mailer).
  `composer.lock` only; Symfony stays on 8.1
- Redaction fails closed: when PHP's regular-expression engine gives up on a long or
  crafted string, the whole string becomes `[unredactable]` instead of an empty string,
  which made the log entry throw and lost the original error
- Failed database queries never log their values: query values are masked on every
  configured connection, and new redaction rule 2h removes a database's own error message (which
  repeats the rejected value, e.g. MariaDB's `Duplicate entry '…'`) after its SQLSTATE and
  error code. `DB_MASK_BINDINGS` is no longer read. The doctor's fix for a check that
  throws now points at the database error code
- API: a client error without its own code (a malformed `Host` header, 418, and until
  Phase 3 also 401/403/419) was answered 500 `INTERNAL_ERROR`; it is now 400
  `BAD_REQUEST`. A body over PHP's `post_max_size` is 413 `PAYLOAD_TOO_LARGE`, and a 422 is
  `VALIDATION_FAILED`
- Redaction keeps standard UUIDs (all lowercase or all uppercase) whole instead of
  turning their digit runs (such as the last group) into `[number]`
- Contract: nine shared redaction cases (`text-database-*`, `text-uuid-kept`)
- Contract and PHP core test tools: PHPUnit 13.4.3 → 13.4.5, for security advisory
  [GHSA-9vw2-f4vp-x7gf](https://github.com/sebastianbergmann/phpunit/security/advisories/GHSA-9vw2-f4vp-x7gf)
  (code execution by other local users through a shared temporary folder; fixed in
  13.4.4, and 13.4.5 corrects 13.4.4's temporary-folder change). `composer audit` passes again
- `version.json`: no codename for 0.1.0. Versions 0.1–0.4 are pre-release (PLAN §2,
  D4); "Kootenai" belongs to 1.0.0, the cutover, so `GET /health` no longer shows it early

### Removed
- The FastAPI + Supabase tree (`apps/`, `packages/`, old guides) and its Cloudflare and
  Railway deploy workflows; preserved at git tag `archive/fastapi-0.x`

---

## Archived FastAPI build (tag `archive/fastapi-0.x`, never released)

The FastAPI + Supabase build that came before the restart. Its code is in the git tag
`archive/fastapi-0.x`; the changes after 0.4.0 to `requirements.txt` and the `.env.example` files
were made later and are only in `dev`'s history (commit `9a9d646`), and the `CLAUDE.md` sections listed below are in the tag
`archive/branch/docs/claude-md-consolidation`. None of it is in 0.1.0 or later.

### FastAPI, after 0.4.0 (not versioned)

#### Added
- RLS migration `h8i9j0k1l2m3` — enables RLS on `site_config` (admin-only),
  `announcements` and `pages` (public read published / staff write), and
  `sermon_sync_logs` (staff read only)
- `tests/test_rls_migration.py` — 17 contract tests asserting the RLS migration
  SQL grants and policies
- `CLAUDE.md` — "Commands", "Environment variables", "Versioning", "PR flow",
  and "CI/CD" sections; per-app env var tables sourced from `app/config.py` and
  both `nuxt.config.ts` files
- `apps/admin/.env.example` — previously missing

#### Changed
- Design system section now defers to `packages/config/src/tokens.css` instead
  of restating hex values
- Test-suite tables corrected against actual runs: API 137 tests (10 files),
  admin 91 (10 files), web 53, `packages/ui` 33
- `apps/api/.env.example` and `apps/web/.env.example` rewritten to match the
  variable names the code actually reads

#### Fixed
- CI: pinned `ruff==0.15.15` in `apps/api/requirements.txt`. The unpinned `ruff>=0.4.0`
  resolved to 0.16.10, whose new default rules failed 176 checks in the archived code
- Tailwind v4 dark mode — added the explicit
  `@variant dark (&:where(.dark, .dark *));` override to both apps' `main.css`
  so `dark:` utilities follow the `.dark` class from `@nuxtjs/color-mode`
  instead of the OS `prefers-color-scheme` media query
- `CoCard` / `CoCardFeatured` — card titles now use dark-mode-aware colors
- `test_rls_migration.py` — removed unused imports flagged by ruff (F401)

#### Removed
- Stale env vars from `.env.example` files that nothing reads:
  `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `REDIS_URL`, `CHURCH_NAME`,
  `ENVIRONMENT`, `GLOO_*` (now stored in `site_config`, not env)

---

### FastAPI 0.4.0 — 2026-06-01

#### Phase 7 — Gloo AI Integration

##### Added
- `connectors/base/ai.py` — `AiConnector` ABC with `moderate(body)` abstract method
- `connectors/providers/ai/gloo.py` — `GlooAiConnector`: OAuth2 client credentials flow to `https://api.gloo.chat/oauth/token`; sends prayer text + tradition context to `/v1/moderate`; fail-open on any exception
- `connectors/providers/ai/grok.py` — `GrokAiConnector`: xAI `grok-3-mini` via OpenAI-compatible endpoint `https://api.x.ai/v1/chat/completions`; church-context system prompt; fail-open if no API key
- `connectors/registry.py` — `get_ai_connector()` factory; reads `ai_provider` from `site_config`; fallback chain: Gloo → Grok → fail-open
- `dependencies/ai_moderation.py` — `moderate_prayer_request(body)` refactored to delegate to `get_ai_connector()` from registry
- Admin Settings UI — AI Moderation section: provider selector (Grok / Gloo), Gloo fields (Client ID, Client Secret, Theological Tradition), Grok API key field
- `site_config` keys: `ai_provider`, `gloo_client_id`, `gloo_client_secret`, `gloo_tradition`, `grok_api_key`
- `tests/test_ai_connectors.py` — tests for Grok, Gloo, fallback chain, and `ai_moderation` dependency

##### Architecture
- AI moderation is now fully provider-swappable via `site_config` with no code changes
- Fail-open at every level: Gloo exception → try Grok; Grok exception → approve submission; Redis unavailable → skip rate limit
- `@pinia/nuxt 0.11.3` pinned for Nuxt 4 compatibility (admin app is `ssr: false`)

---

### FastAPI 0.3.0 — 2026-06-01

#### Phase 6 — Connector Framework

##### Added
- `connectors/base/email.py` — `EmailConnector` ABC with `send_email()` and `send_prayer_notification()` abstract methods
- `connectors/providers/email/smtp.py` — `SmtpEmailConnector` (default; env-var driven: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`)
- `connectors/providers/email/ms365.py` — `Ms365EmailConnector`: Microsoft Graph API, OAuth2 client credentials
- `connectors/registry.py` — `get_email_connector()` factory; reads `email_provider` from `site_config`; fallback to SMTP on misconfiguration
- Admin Settings UI — Email Connector section: provider dropdown (SMTP / Microsoft 365), MS365 credential fields (Tenant ID, Client ID, Client Secret, Sender)
- `site_config` keys: `email_provider`, `ms365_tenant_id`, `ms365_client_id`, `ms365_client_secret`, `ms365_sender`
- RLS policies added via migration `h8i9j0k1l2m3`: `site_config` (admin-only), `announcements` + `pages` (public read published / staff write), `sermon_sync_logs` (staff read only)
- `tests/test_connectors.py` — 14 tests covering EmailConnector ABC, SMTP, MS365, and registry fallback behavior

##### Architecture
- Email delivery is now provider-swappable via `site_config` with no code changes
- Unknown or misconfigured provider always silently falls back to SMTP — email delivery is never interrupted by a config error

---

### FastAPI 0.2.1 — 2026-05-29

#### Phase 5b — Prayer Board Completion

##### Added
- Admin Settings page (`pages/settings/index.vue`) — Prayer chain email configuration; save/load via `GET|PATCH /site-config`
- `GET /prayer-requests/public` endpoint — approved requests only; PII stripped via `PrayerRequestPublic` schema
- Public prayer board at `apps/web/app/pages/prayer/board.vue` — displays approved, unanswered requests; no login required
- `PATCH /prayer-requests/{id}/answered` endpoint — staff+; marks request as answered
- Admin Prayer Queue — Active tab showing approved unanswered requests with Mark Answered action
- Additional Vitest coverage for Settings and Prayer Queue pages (83 total admin tests)

---

### FastAPI 0.2.0 — 2026-05-29

#### Phase 5 — Prayer Board

##### Added
- `public.prayer_requests` table — UUID PK, canonical schema (body, name, email, ai_score, ai_reason, moderated_at/by, is_answered, prayer_count, expires_at); RLS enabled
- `public.church_events` — migrated PK from VARCHAR to UUID
- API: `POST /prayer-requests` (public, rate-limited 3/hr/IP, Grok AI moderated)
- API: `GET /prayer-requests` (member+), `GET /prayer-requests/pending` (staff+), `PATCH /prayer-requests/{id}` (staff+)
- Rate limiting via Upstash Redis (`UPSTASH_REDIS_URL`, `UPSTASH_REDIS_TOKEN`); fail-open
- AI moderation via xAI Grok (`GROK_API_KEY`); fail-open; Phase 6 will add Gloo as primary
- `apps/web/app/pages/prayer.vue` — public prayer submission form; Prayer added to nav and footer
- `apps/admin/app/pages/prayer/index.vue` — staff moderation queue; Prayer added to admin sidebar
- 52 new tests (20 API + 10 web + 12 admin + layout updates); all passing

##### Architecture
- Documented ChurchOS as single-tenant portable CMS (Phase 9 = portability, not multi-tenancy)
- UUID PK convention established for all new tables going forward

---

### FastAPI 0.1.0 — 2026-05-28

#### Phase 4 — Admin Dashboard

##### Added
- `apps/admin` — Full admin dashboard Nuxt 4 application
- `layouts/default.vue` — Persistent sidebar with ChurchOS brand, nav, version badge; topbar with user identity and sign-out
- `pages/index.vue` — Dashboard landing page with quick-nav cards to Sermons and Events
- `pages/sermons/index.vue` — Sermon list table with Published/Draft badges and edit links
- `pages/sermons/[id]/edit.vue` — Sermon PATCH form; preserves Logos-synced fields
- `pages/events/index.vue` — Event list table with Published/Draft badges and edit links
- `pages/events/[id]/edit.vue` — Event PATCH form with all fields and toggles
- `apps/api/app/dependencies/rbac.py` — `require_role()` dependency factory (guest → superadmin)
- Sermon and Event schemas, models, CRUD, and routers
- Alembic migrations for `sermons` and `church_events` tables
- `CHURCH_ID` env var support; guard returns `[]` when not configured

##### Fixed
- Replaced `python-jose` with `PyJWT>=2.8.0` (incompatible with `cryptography>=42` on Railway Python 3.13)
- Removed unused `import pytest` flagged by ruff F401
- `pnpm-lock.yaml` stale `@railway/cli` specifier removed
- `IndexError` in `main.py` when resolving parent paths in Railway container

##### Infrastructure
- Railway env vars configured: `CHURCH_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_JWT_SECRET`
- API live: https://churchos-production-c6ae.up.railway.app
- `/sermons` returning live Logos-synced data in production
- `/events` returning `[]` (no events created yet — expected)

---

#### Phase 3 — Supabase Auth & Database

##### Added
- Supabase Auth integration with JWT verification (PyJWT, HS256)
- `public.profiles` table with RBAC roles
- `public.churches` table (`id: "default"`, name: "Libby Church of the Nazarene")
- `public.sermons` table (Logos-synced, VARCHAR PKs, RLS enabled)
- `public.church_events` table
- `GET /me` endpoint — returns authenticated user's profile
- Row Level Security on `profiles` and `sermons`

---

#### Phase 2 — Public Website

##### Added
- Public-facing Nuxt 4 site: homepage, sermons, about, contact
- Static generation via Cloudflare Pages (Nitro cloudflare-pages preset)
- Currently uses mock sermon/event data (live API wiring deferred to Phase 10)

---

#### Phase 1 — Design System

##### Added
- Tailwind CSS v4 design tokens: forest, kootenai, gold, charcoal, stone palettes
- Font stack: Cinzel (display), Lora (body/scripture), DM Sans (UI)
- Shared component classes: btn-primary, btn-secondary, btn-ghost, co-card, etc.
- Dark mode via @nuxtjs/color-mode (class strategy)
- `packages/ui` shared component library

---

#### Phase 0 — Repo & Tooling

##### Added
- pnpm workspaces + Turborepo monorepo scaffold
- GitHub Actions CI: turbo pipeline + pytest pipeline
- Cloudflare Pages deployment (production + staging)
- Railway.app deployment (FastAPI backend)
- Branch protection on main, staging, dev (PRs + CI required)
- `version.json` — semantic versioning visible in footer, admin topbar, `/health`
- `GET /health` → `{"status":"ok","version":"0.1.0","codename":"Kootenai"}`
