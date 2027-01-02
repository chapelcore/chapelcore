# ChapelCore — CLAUDE.md

> **Status: Approved** by the owner 2026-10-09 (PR #80)

Project conventions for AI-assisted and human development.
**This file is the single source of truth for how we work.**

| Doc | Owns |
|---|---|
| [PLAN.md](PLAN.md) | Roadmap, phases, done criteria, open decisions |
| [docs/design/DOMAIN-MODEL.md](docs/design/DOMAIN-MODEL.md) | What the data looks like, in every language (normative) |
| [CHANGELOG.md](CHANGELOG.md) | What shipped |

---

## What this is

ChapelCore (formerly ChurchOS) is a modular, open-source church CMS. It is built first for Libby Church of
the Nazarene, where it will replace https://libbynaz.org, and is designed so any
church can self-host it on inexpensive cPanel shared hosting.

**State of the repo (2027-01-01):** Phase 1 is done and released as **0.1.0** (tag `v0.1.0`):
the contract (`libs/shared/contract`, with its suite), the PHP core (`libs/php/native/core`), the
Laravel API (`apps/api/laravel`), the TypeScript core (`libs/ts/native/core`), the admin and site
placeholders (`apps/admin/nuxt`, `apps/web/nuxt`), end-to-end tests (`e2e/`) and the deploy
pipeline (`scripts/deploy/`, `.github/workflows/deploy.yml`). Its plan is
[docs/plans/phase-1.md](docs/plans/phase-1.md). The workflow deploys test from `staging` and
production from `main` (after the owner's Approve); production serves the API and the admin, and
the old site at `libbynaz.org/` is unchanged ([docs/runbooks/release.md](docs/runbooks/release.md),
[docs/runbooks/hosting.md](docs/runbooks/hosting.md)). **Phase 2** (design system → 0.2.0) is under way
([docs/plans/phase-2.md](docs/plans/phase-2.md)): iterations 2.2 (Libby's theme in `libs/shared/theme` and the
contrast gate), 2.3 (self-hosted fonts in `libs/shared/fonts`, the font check, and Libby's logos and
icons), 2.4 (the Vue component library in `libs/ts/vue/ui` and the shared stylesheets in
`libs/shared/theme/css`), 2.5 (the apps in Libby's theme) and 2.6 (the screenshot comparisons) are
done. Since 2.5 the admin has its shell
(a skip link, a top bar with the church's name, the version badge and the scheme switch, and a
navigation) and its status page is built from the component library; the site's coming-soon page wears
the theme, with the church's seal and icons when built with the logo setting, and `/design` shows the
theme's colors, fonts and components; the end-to-end tests include accessibility checks and, in CI,
compare screenshots of `/design`, the admin's status page and the coming-soon page with approved ones.
None of Phase 2 is released
yet (0.2.0 is iteration 2.7).
The project was renamed from ChurchOS to ChapelCore on 2026-10-17 (PLAN D19). The project restarted as
**Nuxt + Laravel** (2026-10-07). The previous FastAPI + Supabase build is preserved at git tag
`archive/fastapi-0.x`; its code is no longer in the working tree. Do not extend it.
Restore pieces from the tag only when a phase plan says so:

```bash
git checkout archive/fastapi-0.x -- apps/api     # example: bring the FastAPI app back
```

---

## Workflow (non-negotiable)

Every phase and feature follows these steps in order. Nothing is skipped because a
change "looks small".

1. **Plan review before development.** Expand the phase from PLAN.md into a detailed
   plan (domain objects, endpoints, screens, tests, dependencies, risks) and present
   it to the owner. No branch and no code until the owner approves.
2. **Docs change first.** Agreed adjustments go into PLAN.md, DOMAIN-MODEL.md and the
   contract schemas *before* implementation, in a reviewed PR.
3. **Branch + failing tests.** Create `feature/phase-N-description` from `dev`. Write
   the tests for the iteration (unit, contract, end-to-end including UI behavior),
   commit them, and confirm they fail for the expected reason.
4. **Show before writing.** Before creating or changing any file (tests, application
   code, config, build or CI files), show the owner the complete code with an
   explanation of what it does, why it exists, and how it connects. Write it only after
   approval. This includes adding a dependency. From iteration 1.4 on, code is reviewed
   **per checkpoint**: a checkpoint is one commit; its tests are shown, written and seen
   failing first, then its code is shown and written. The interesting parts are
   explained, and each checkpoint ends with a command the owner runs to see it work.
   From iteration 1.5 on, the owner types the logic code (middleware, controllers,
   adapters, commands) from the complete worked example; Claude writes the tests and the
   plumbing (skeleton, dependencies, configuration, CI) and reviews the owner's diff before
   each commit.
5. **Dependency approval.** Every new third-party package (Composer, npm, pip, GitHub
   Action) needs explicit owner approval, with: what it does, why the language or
   framework built-ins aren't enough, maintenance and security status, and license.
6. **Native first.** Build in the plain language library (`libs/<lang>/…`) first.
   Framework code (Laravel, Nuxt, …) stays a thin adapter: routing, HTTP, storage
   wiring, configuration. No business rules in framework code.
7. **Test against the real backend.** Unit tests may use test doubles, but every
   phase also has end-to-end tests where a real browser drives the real frontend
   against the real API and a real database. A feature isn't working until those pass.
8. **Contrast gate.** UI changes must pass the automated WCAG AA contrast check in
   light and dark mode. The `contrast` CI job checks that the theme's generated files are
   current, that every approved color pair meets its minimum in both modes, that the apps
   use only theme tokens, each in a property that takes its role (text tokens in `color`,
   background tokens in `background`, and so on), and that every font file matches its recorded
   source and every `@font-face` loads one of them
   ([phase-2.md §6.2](docs/plans/phase-2.md), [theme README](libs/shared/theme/README.md)).
   The `e2e` job also compares screenshots of `/design`, the admin's status page and the
   coming-soon page with approved ones; a change of look made on purpose gets new pictures on
   its branch ([runbook §9.6](docs/runbooks/development.md)).
9. **CI/CD for everything that can be automated.** Lint, static analysis, tests,
   builds, deploys, migrations and post-deploy health checks run in GitHub Actions.
   Manual steps are temporary and written up as a runbook.
   - **Never merge on red.** Every CI job is a required check in the branch rulesets
     ([runbook](docs/runbooks/github-repository.md)); a failing check is fixed, not bypassed.
   - **Pin versions.** Every dependency and tool (linters, formatters, test runners,
     GitHub Actions) is pinned by lockfile or exact version, so a passing build can't
     start failing by itself. Upgrades arrive as their own reviewed PRs. The CI runner image is
     the exception for the screenshot comparisons ([runbook §9.7](docs/runbooks/development.md)).
10. **Done means live.** A phase is complete only when it has been verified by the
    owner in the UI on test.libbynaz.org **and** released to libbynaz.org. Every done
    criterion is checked off at release; ✅ is never set with open items.
11. **Docs move with code.** Any change to behavior, schema, commands or env vars
    updates the relevant doc and `CHANGELOG.md` (`## [Unreleased]`) in the same PR.
    Docs describe what the code *does*, not what it is meant to do.
12. **Help ships with the feature** (from Phase 3 on). Every user-facing change adds
    or updates its help article in `docs/help/`, adds an entry to that release's
    release notes, and, when a task has several steps, a "Show me how" guided tour.
    Tours only start when someone clicks them. No "new" badges.
13. **Commit often** on the feature branch: one working, tested unit per commit.

---

## Coding standards

Follow the established standard of **the layer the file belongs to**. Where a
framework's convention differs from its language's, framework code follows the
framework, and plain-language libraries follow the language. Formatters and linters
enforce this in CI; nothing is formatted by hand.

| Layer | Standard | Enforced by (pending approval) |
|---|---|---|
| Plain PHP (`libs/php/native/*`) | PSR-4 autoloading, **PER Coding Style 2.0**, strict types, `final readonly` value objects | Pint (`per` preset), PHPStan (max level) |
| Laravel (`apps/api/laravel`) | Laravel conventions (e.g. Eloquent attributes are `snake_case` column names, while plain PHP properties are `camelCase`) | Pint (`laravel` preset), PHPStan + Larastan |
| Plain TypeScript (`libs/ts/native/core`) | `strict` tsconfig, ESM, no framework imports | ESLint (typescript-eslint), Prettier |
| Vue (`libs/ts/vue/ui`) | Official Vue style guide (priority A–C), `<script setup lang="ts">` | eslint-plugin-vue |
| Nuxt (`apps/web/nuxt`, `apps/admin/nuxt`) | Nuxt directory and auto-import conventions | @nuxt/eslint |
| Python (later) | PEP 8, typed | ruff, mypy |
| SQL | `snake_case`, plural table names; values always bound (`?`), never typed into the SQL, so a failed query never logs them | migration review |
| JSON (transport) | `camelCase` fields, always-present nullables | contract schemas |

Every file starts with a short header comment: what it does, why it exists, and how
it connects.

**American English, always.** Everything we write uses American words and spelling:
docs, code comments, identifiers, UI text, help articles, release notes, commit messages
and PRs. For example: behavior, color, center, gray, license (noun and verb), analyze,
organization, labeled, canceled, enroll, honor, modeled, recognize, finalize, math.
Names we don't control keep their own spelling: third-party commands, options and UI
labels, and quoted text (for example PHPStan's `analyse` command, which our
`composer … analyse` scripts mirror).

---

## Stack (target)

| Layer | Technology |
|---|---|
| Public site | Nuxt (Vue 3), statically generated |
| Admin | Nuxt (Vue 3), static SPA |
| Styles | Plain CSS from theme tokens (PLAN D22), with the component library in `libs/ts/vue/ui` |
| API | Laravel on **PHP 8.5** (8.4 minimum supported), over `libs/php/native/core` |
| Database | MariaDB 11.4 (default); PostgreSQL supported via config, tested from Phase 3 (PLAN D20) |
| Auth | Laravel session auth via Sanctum (cookie-based SPA auth) |
| Tests | PHPUnit · Vitest · contract suite · end-to-end browser tests (Playwright, with axe accessibility checks and screenshot comparisons) |
| Monorepo | pnpm workspaces + Turborepo; Composer for PHP |
| CI/CD | GitHub Actions → SSH deploy to Namecheap |
| Hosting | Namecheap Stellar Business (cPanel, PHP selector, MariaDB, SSH, cron) |

The API and placeholder versions of the public site and the admin are built (Phase 1, 0.1.0); the
later phases build the rest.

---

## Repository layout (target)

See [PLAN.md §2](PLAN.md#2-architecture-at-a-glance). Two rules:

- **Apps:** `apps/<role>/<framework>`, e.g. `apps/web/nuxt`, `apps/admin/nuxt`, `apps/api/laravel`.
- **Libraries:** `libs/<language>/<platform>/<name>`, where `native` means no framework,
  e.g. `libs/php/native/core`, `libs/ts/native/core`, `libs/ts/vue/ui`. Language-neutral
  assets live in `libs/shared/` (`contract`, `theme`, `brand`, `fonts`). The folder states what a library
  may depend on.

---

## Environments & hosting

| Env | Site + admin | API | Deployed from |
|---|---|---|---|
| dev | `localhost` | `localhost:8000` | working branch |
| test | `https://test.libbynaz.org` | `https://api.test.libbynaz.org` | `staging` (automatic) |
| prod | `https://libbynaz.org` | `https://api.libbynaz.org` | `main` (after the owner's Approve) |

Per environment: `/` = public site, `/admin` = admin. The API runs on an `api.`
subdomain (Libby) or at `/api` on the same domain; the layout is configuration
(PLAN D16), and every API path is written relative to `{apiBase}`. Laravel code
lives outside `public_html`. TLS certificates are Let's Encrypt, renewed automatically by
`acme.sh` from its own cron line (PLAN D18; the one exception to the single-cron rule until
the Phase 3 scheduler exists); `libbynaz.org` and `www` still present a Sectigo certificate
([hosting.md §7](docs/runbooks/hosting.md)). Background work runs from one cPanel cron entry (every
5 minutes) that invokes the ChapelCore scheduler. Secrets live only in server-side `.env`
files and GitHub Actions secrets, never in git.

---

## Git workflow & releases

- `feature/phase-N-description` or `fix/short-description`, cut from `dev`
- `feature/*` → `dev` (CI) → `staging` (test, every two weeks) → `main` (prod, after owner sign-off)
- `main`, `staging`, `dev` are protected: PRs only, all CI jobs required
- Hotfix: `fix/*` from `main`, merged back into `staging` and `dev`
- Release: a PR into `dev` bumps `version.json` and finalizes CHANGELOG. A promotion PR (`dev` →
  `staging` → `main`) can't carry a commit of its own, so the promotions carry that result
  unchanged; the merge commit on `main` is tagged `vX.Y.Z`
- No orphan work: every branch is merged, or deleted with a note in its PR

Commit messages: Conventional Commits (`feat(prayer): …`, `fix(api): …`, `docs: …`).

---

## Versioning

Semantic versioning. Release codenames follow Kootenai River Valley geography (rivers,
creeks, lakes and mountains), one per minor release: **1.0.0 Kootenai** (cutover) → 1.1.0 Cabinet → 1.2.0 Fisher →
1.3.0 Quartz → … → 2.0.0 Yaak (first breaking change). Version map: PLAN.md §2.

`version.json` is the only place the version is written. The site footer, the admin
badge and `GET {apiBase}/health` read it; they never hardcode it.

---

## RBAC roles

`superadmin → admin → staff → member → guest`. Authorization rules live in
`libs/php/native/core`; Laravel policies call them. Every protected endpoint is
checked server-side. Frontend guards are UX only.

---

## Security requirements (always enforce)

- **Sessions:** server-side sessions in a host-only `__Host-` cookie on the API host
  (Secure, HttpOnly, SameSite=Lax, no Domain). Never set cookies on `.libbynaz.org`,
  so production cookies can't reach test. No credentials in `localStorage`,
  `sessionStorage` or JS-readable cookies.
- **CSRF:** the token comes from `GET {apiBase}/auth/csrf`, is held in memory, and is
  sent as the `X-CSRF-TOKEN` header on every state-changing request
- **Auth contract:** every backend implements the auth contract in DOMAIN-MODEL §5.0
  using its framework's own vetted auth. No hand-written session, token or crypto code.
- **Passwords:** PHP `password_hash` (Argon2id/bcrypt); login throttling; two-factor
  sign-in for staff and above (PLAN D9)
- **Least privilege:** the browser never talks to the database. All data access
  goes through the API.
- **Secrets at rest:** secret settings encrypted (Laravel encrypted casts), never
  returned to the browser, and masked in the admin
- **Personal data:** column-level encryption for directory data (Phase 9); no bulk
  export endpoint for directory or giving records
- **Rate limiting** on every public write endpoint, keyed on the real client IP
  (proxy-aware)
- **Prayer requests are `pending` until a person approves them.** Automation may only label.
- **Card data never touches our servers.** Stripe.js handles all card input.
- **Dependencies:** `composer audit` and `pnpm audit` run in CI; findings block release
- **CORS:** only the environment's own site origin is allowed, with credentials; no
  wildcards (not needed at all in the same-origin layout)
- **Database character set:** `utf8mb4` everywhere (the host default is `latin1`)
- **Logging:** only through the logging port (PSR-3 in PHP). Passwords, tokens, secret
  values, prayer text and personal data are redacted before anything is written. Users
  see a reference code, never a stack trace.

---

## Design system

Libby's theme is `libs/shared/theme/libby/tokens.json`: the palette, the semantic color
tokens (each with a role and a light and a dark value; text and ui tokens also list the
backgrounds they are approved on), fonts, type scale, spacing, radii, shadows and motion. It is
the authority for Libby's look; the CSS and the pair list are generated from it
([theme README](libs/shared/theme/README.md)). It restores the original Kootenai palette (drift
analysis: [phase-2.md §3](docs/plans/phase-2.md); the original values, for example:
`/home/pj/projects/churchos-v7-archive/packages/config/tailwind.config.ts`). The component library
(`libs/ts/vue/ui`) puts `cc-` classes on its elements, and the theme's `css/base.css` and
`css/components.css` style them from semantic tokens ([runbook §10](docs/runbooks/development.md)).
Both apps load them (`css` in each `nuxt.config.ts`) and build their pages on them; the site's
`/design` page shows every color token, font and component ([phase-2.md §6.5](docs/plans/phase-2.md)).

Principles that carry over: forest green (primary), Kootenai teal (secondary),
stained-glass gold (accent), teal-tinted charcoal (dark surfaces), warm river stone
(light surfaces). Fonts: Cinzel (display), Lora (body, scripture), DM Sans (UI).
Components use **semantic** tokens, never raw palette values, so another church can
rebrand by editing tokens only; `pnpm check:colors` fails on any color that isn't a theme token.

Fonts are self-hosted (PLAN D23): the projects' own files, unmodified, in `libs/shared/fonts/`, listed
with their sources and checksums in [SOURCES.md](libs/shared/fonts/SOURCES.md). Libby's three are
declared in `libby/fonts.css`. Libby's logos and icons are in `libs/shared/theme/libby/logo/`; the
Church of the Nazarene's logo and name are its registered trademarks, and neither they nor Libby's
artwork are covered by any license of this repository
([NOTICE.md](libs/shared/theme/libby/logo/NOTICE.md)).

**Project brand** (PLAN D21): ChapelCore's own logo, icons and colors, separate from church
themes. The main kit is `graphite` (graphite arch, huckleberry keystone); `keystone` and
`rose` are alternatives. Each lives in `libs/shared/brand/<kit>/`: `--chapelcore-*` color and
font tokens, logos, icons, social images and a brand sheet. Fonts: Source Serif 4 (name,
headings) and Atkinson Hyperlegible Next (interface); Atkinson's file is in `libs/shared/fonts/`,
and Source Serif 4's isn't in the repository yet. It is for ChapelCore's own screens
(admin badge, installer, docs site), never a church's theme. The files are generated outside
the repository and aren't edited by hand ([libs/shared/brand/README.md](libs/shared/brand/README.md)).
The admin uses graphite for its icons and its version badge; the public site uses none of the
brand.

---

## Domain model

[docs/design/DOMAIN-MODEL.md](docs/design/DOMAIN-MODEL.md) is normative. If code
disagrees with it, the code is wrong, or the document is changed first through its
change process. Transport JSON is `camelCase` with always-present nullables; storage
is `snake_case`; in-code names follow the language or framework standard above.

---

## Commands

From the repo root, with Node 24 active (`fnm use`). Setup:
[docs/runbooks/development.md](docs/runbooks/development.md). All verified 2026-12-02, except the two `deploy:` rows (2027-01-01), the `check:colors`, `check:contrast` and `theme:build` rows (2026-12-18), the `check:fonts` row (2026-12-29), and the `@chapelcore/vue-ui` row (2026-12-30).
Do not document a command until it has been run successfully.

| Command | What it does |
|---|---|
| `pnpm install` | Install every workspace package's dependencies |
| `pnpm check:pins` | Fail if any dependency or GitHub Action isn't pinned to an exact stable version |
| `pnpm check:colors` | Fail if a color in the apps, `libs/ts/vue/ui` or the theme's hand-written files doesn't come from a theme token, or a token sits in the wrong kind of property (rules: [theme README](libs/shared/theme/README.md)) |
| `pnpm check:contrast` | Fail if any approved color pair of a theme or a brand kit misses its WCAG AA contrast, in light or dark mode |
| `pnpm check:fonts` | Fail if a file in `libs/shared/fonts/` isn't listed in its `SOURCES.md`, a listed file is missing or differs from its SHA-256, a family folder has no `OFL.txt`, or code under `apps/` or `libs/` has an `@font-face` that loads anything but a listed font, or any of that code names Google Fonts' servers |
| `pnpm theme:build` · `pnpm theme:build --check` | Write each theme's generated files (`tokens.css`, `pairs.json`, `swatches.css`) from its `tokens.json` · check only: fail when one is missing or out of date, or a theme breaks a rule |
| `pnpm format` · `pnpm format:check` | Format code files with Prettier · check only (Markdown is not formatted) |
| `pnpm test:scripts` | Tests for `scripts/`, for the theme's hand-written stylesheets and for the test stack's port check (Node's built-in test runner) |
| `pnpm lint` · `pnpm type-check` · `pnpm test` · `pnpm build` | Run that task in every workspace package through Turborepo (the contract, the TypeScript core, the component library and both apps define `lint`, `type-check` and `test`; the core and the apps also `build`; every one of these builds the core first, and the apps' `build` needs `CHAPELCORE_API_BASE`; the `e2e` package defines `lint` and `type-check` only, so `pnpm test` never needs PHP or MariaDB) |
| `pnpm e2e` | Build the apps for the test stack, then run the end-to-end tests (Playwright, Chromium and Firefox) against a real API and the `chapelcore_test` database; needs MariaDB and the one-time browser install; the screenshot comparisons run only in CI or with `CHAPELCORE_VISUAL=1` ([runbook §9](docs/runbooks/development.md)) |
| `pnpm contract:suite` | Run the contract suite against the API on both route layouts (starts the APIs itself; uses `chapelcore_test`, so not at the same time as `pnpm e2e` or the Laravel tests) |
| `pnpm audit` | Known vulnerabilities in npm dependencies |
| `pnpm deploy:build --env test` (or `production`) | Build the release archive and its checksums in `dist/deploy/` (refuses a working tree with uncommitted changes in the apps, libs, `version.json` or `server.sh`; the apps' build address comes from `CHAPELCORE_API_BASE` and the church's name from `CHAPELCORE_SITE_NAME`, `CHAPELCORE_SITE_LOGO=libby` adds Libby's seal and icons to the site and builds only with Libby's name, and the site is included when `CHAPELCORE_DEPLOY_WEB=true`) |
| `pnpm deploy:check dist/deploy/<id>.tar.gz` | Check a release archive: contents, modes, no links or dev packages, and that `artisan --version` runs from it |
| `pnpm --filter @chapelcore/contract test` | Contract self-tests in TypeScript (ajv) only |
| `pnpm --filter @chapelcore/core test` | TypeScript core tests only (Vitest; the API client's against a real local HTTP server) |
| `pnpm --filter @chapelcore/core generate` | Regenerate the core's types from the contract schemas (after any schema change) |
| `pnpm --filter @chapelcore/core build` | Build the TypeScript core to `dist/` (the apps import it from there; build it before running an app's own commands) |
| `pnpm --filter @chapelcore/vue-ui test` · `lint` · `type-check` | The component library's tests (Vitest, jsdom), ESLint or `vue-tsc` only (it has no build step; no API needed) |
| `pnpm --filter @chapelcore/admin test` · `pnpm --filter @chapelcore/web test` | The admin's or the site's tests only (Vitest with `@nuxt/test-utils`; no API needed) |
| `pnpm --filter @chapelcore/admin dev` · `pnpm --filter @chapelcore/web dev` | Run the admin on `http://localhost:3001/admin/` or the site on `http://localhost:3000` |
| `composer install --working-dir=libs/shared/contract` | Install the contract's PHP test tools from `composer.lock` |
| `composer --working-dir=libs/shared/contract test` | Contract self-tests in PHP (opis, PHPUnit) |
| `composer --working-dir=libs/shared/contract format` · `format:check` | Format the contract's PHP with Pint (PER Coding Style) · check only |
| `composer audit --locked --working-dir=libs/shared/contract` | Known vulnerabilities in the contract's Composer dependencies |
| `composer install --working-dir=libs/php/native/core` | Install the PHP core's dependencies from `composer.lock` |
| `composer --working-dir=libs/php/native/core test` | PHP core tests (PHPUnit; checks output against the contract) |
| `composer --working-dir=libs/php/native/core analyse` | PHPStan at max level on the PHP core |
| `composer --working-dir=libs/php/native/core format` · `format:check` | Format the PHP core with Pint (PER Coding Style) · check only |
| `composer audit --locked --working-dir=libs/php/native/core` | Known vulnerabilities in the PHP core's Composer dependencies |
| `composer install --working-dir=apps/api/laravel` | Install the Laravel API's dependencies from `composer.lock` |
| `composer --working-dir=apps/api/laravel test` | Laravel API tests (PHPUnit against the `chapelcore_test` MariaDB database; checks responses against the contract) |
| `composer --working-dir=apps/api/laravel analyse` | PHPStan at max level with Larastan on the Laravel API |
| `composer --working-dir=apps/api/laravel format` · `format:check` | Format the Laravel API with Pint (Laravel preset) · check only |
| `composer audit --locked --working-dir=apps/api/laravel` | Known vulnerabilities in the Laravel API's Composer dependencies |
| `php apps/api/laravel/artisan migrate` | Create or update the API's tables in the database named in its `.env` |
| `php apps/api/laravel/artisan serve` | Run the API locally on `http://localhost:8000` |
| `php apps/api/laravel/artisan chapelcore:heartbeat` | Record a scheduler heartbeat (cron runs this every 5 minutes on the server) |
| `php apps/api/laravel/artisan chapelcore:doctor` | Check this server and print a fix for each problem; exits 1 when any check is `down` |
