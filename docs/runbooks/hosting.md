# Runbook — Hosting (Namecheap shared hosting, cPanel)

> **Maintainer runbook** for the Libby deployment. It is also the raw material for the
> setup help articles in [docs/help/setup/](../help/setup/README.md) and the Phase 12 new-church guide.
> How a release is deployed and rolled back is in [release.md](release.md).
> **Last verified:** 2026-10-16 (hosting session, Phase 1 iteration 1.2); the server checks
> marked "2026-12-04" were run in the iteration 1.9 server spike, and production's setup
> (§4, §5, §8) was checked on 2026-12-09 and 2026-12-11 (iteration 1.10). The certificates (§7)
> were checked on 2026-12-23.
> **Review:** at every release, and whenever the host changes something.

Values that identify the account (cPanel username, server IP and server name) are written as
placeholders here because this repository is public. The real values are in the owner's
records and in the GitHub environment secrets.

| Placeholder | Meaning |
|---|---|
| `<cpanel-user>` | cPanel username (also the SSH user) |
| `<server-ip>` | The account's shared IP address |
| `<server-host>` | The server's hostname (`<name>.web-hosting.com`) |

---

## 1. The account

- Namecheap **Stellar Business** shared hosting, cPanel 134, CloudLinux (CageFS, PHP selector)
- Web server: **LiteSpeed** (reads Apache `.htaccess`), with HAProxy in front
- Database: **MariaDB 11.4.13**. Server default charset `latin1`, so ChapelCore always uses `utf8mb4`.
- DNS: Namecheap hosting nameservers (`dns1/dns2.namecheaphosting.com`). New subdomains get
  their DNS records automatically.
- Tools on the server: `git`, `rsync`, `tar`, `curl`. **No Composer and no Node**, which is
  fine: CI uploads finished builds including `vendor/`, and the deploy script is plain `sh`.
- Server time zone: US Eastern.
- **Disk quota** (checked 2026-12-04): 51,200 MB and 600,000 files, of which about 1.5 GB and
  4,400 files were in use. A release is at most about 150 MB and 9,000 files (the API's
  `vendor/`), so five releases for each of the two environments fit easily.
- **Client IP** (checked 2026-12-04, with a forged `X-Forwarded-For: 203.0.113.9` sent to a
  temporary test page): PHP's `REMOTE_ADDR` is the real caller's address, and PHP already sees
  `HTTPS=on`. The proxy in front **replaces** any `X-Forwarded-For` the caller sends instead of
  adding to it, so the forged address never arrived. Therefore **`CHAPELCORE_TRUSTED_PROXIES`
  stays empty** in every environment's `.env`: trusting nobody is correct here, and rate
  limits count real clients. Not tested: forged `X-Real-IP` or `Forwarded` headers, which
  Laravel ignores while no proxy is trusted.

## 2. SSH

1. cPanel → **Manage Shell** → turn on **Enable SSH access**. The SSH Access page on its own
   is not enough: without this switch the server answers *"Shell access is not enabled on
   your account!"*
2. cPanel → **SSH Access** → **Manage SSH Keys** → **Import Key**. Paste only the *public*
   key, leave the private-key and passphrase boxes empty, then **Manage → Authorize**.
3. Connect: `ssh -p 21098 <cpanel-user>@<server-ip>`

**Server host key fingerprint** (check it on first connect; deploys verify it automatically):

| Type | Fingerprint |
|---|---|
| ED25519 | `SHA256:5W6bO2cDCpyMDfQy9q7LES2Ne+91z4yEKs0eD74fRtg` |
| ECDSA | `SHA256:mSHJJQAC3uiy1zWXvURVILbcLdzdTyNmaZFvLZlhozw` |
| RSA | `SHA256:SfhIaVdWtfD3oUDBXJDMlKUC6ADDsZkzmLEPvCAGtqk` |

**Keys in use:**

| cPanel name | Purpose | Where the private key lives |
|---|---|---|
| `pj-ws1` | Owner's own access (and Claude Code, with the owner's approval per command) | Owner's machine |
| `chapelcore-deploy-test` | GitHub Actions deploys to **test** | GitHub environment `test` (from iteration 1.9) |
| `chapelcore-deploy-prod` | GitHub Actions deploys to **production** (key added 2026-12-07) | GitHub environment `production` |

**What separate keys do and don't do.** Both keys log in as the same cPanel user, who owns
`~/chapelcore/prod` and `public_html` as well as test. So a leaked test key, or any PHP running
as that user (the test site, or a migration in a test release), can reach production's files,
including its `.env`. One cPanel account can't separate the two environments; a second hosting
account for test would, at extra cost (revisit before the directory data of Phase 9). What the
pipeline built in iteration 1.9 does instead:

- separate keys, so either can be revoked alone;
- the key exists only in the deploy job, which runs nothing installed from npm or Composer;
- `restrict` in front of both keys (next section);
- production deploys only from `main`, after the owner's Approve.

A forced `command=` on the key wouldn't help: a leaked key could upload its own script.

To revoke a key, delete it in Manage SSH Keys.

### Keep `restrict` on the deploy keys

`restrict` in front of a key's line in `~/.ssh/authorized_keys` turns off port forwarding,
agent and X11 forwarding and terminals for that key; commands still run. cPanel doesn't keep it:
authorizing a key writes its line **without options**. (Checked 2026-12-04: opening Manage SSH
Keys left the file unchanged, but **Deauthorize, then Authorize again** rewrote the line without
`restrict`.) So after **every** Authorize of a deploy key, whether creating or rotating it:

1. Connect with your own key and put `restrict ` (with the space) at the start of that key's
   line in `~/.ssh/authorized_keys`. The key's cPanel name is the last word of its line.
2. Check each deploy key's line starts with it. This prints the line number and the first word
   of each deploy key's line, `restrict` or the key type:
   ```bash
   grep -n 'chapelcore-deploy' ~/.ssh/authorized_keys | cut -d' ' -f1
   ```
3. Check the key still runs a command (`ssh … true` succeeds) and still copies a file (`scp` a
   small file to the server and delete it; the deploy uploads with `scp`). With `restrict`, a
   request for a terminal is refused (seen in the 2026-12-04 spike); step 2 is the check to rely on.

Nothing in the pipeline can enforce this, so `restrict` is defense in depth, not a guarantee.

**Verified 2026-10-16:** a GitHub-hosted runner checked the pinned ED25519 fingerprint,
logged in with the test deploy key and wrote a file (risk R4).
On 2026-10-17 that key was replaced by `chapelcore-deploy-test` (fingerprint
`SHA256:L8Lt9y2+aWswFJZKBZpmuZnwVVrViFphgrRM6IEYC+s`) for the rename; the old
`churchos-deploy-test` key is deleted and refused.

## 3. PHP

- **Set the version:** cPanel → **PHP Tweaks** → **Account settings** → **8.5**. The version
  radio buttons elsewhere on that page only choose *which version's extensions you're
  editing*; they don't change the active version.
- **Then set the extensions.** Extensions belong to the active version, so set the version
  first. Required (grayed-out ones are built in and always on; the "Can't be enabled… Built in"
  pop-up is harmless):
  `bcmath ctype curl dom fileinfo filter hash intl mbstring openssl pdo pdo_mysql session
  sodium tokenizer xml xmlwriter zip` plus OPcache.
- **Check from SSH:** `php -v` (command line) and the deployed `/health` (web) should both
  show 8.5. Argon2id: `php -r 'var_dump(defined("PASSWORD_ARGON2ID"));'`
- The selector's state is in `~/.cl.selector/defaults.cfg` (`[versions] php = 8.5`).
- The account can't change `realpath_cache_ttl` (120 s). See §5.
- **Web PHP and OPcache** (read from a request on 2026-12-04, PHP 8.5.13 under LiteSpeed):
  `opcache.enable=1`, `opcache.validate_timestamps=1`, `opcache.revalidate_freq=2`,
  `opcache.revalidate_path=0`, `realpath_cache_ttl=120`, `realpath_cache_size=4096K`. A changed
  file is noticed within about 2 seconds; the longer lag after switching `current` comes from
  the realpath cache (§5).
- **Which `php`:** in an SSH shell `php` is `/usr/local/bin/php`, the real command-line build.
  **Under cron, `php` is `/usr/bin/php`, the `cgi-fcgi` build**, with `PATH=/usr/bin:/bin`
  (checked 2026-12-04 with a one-off cron line). So every cron line names
  `/usr/local/bin/php` by its full path (§8). The deploy script and `chapelcore:doctor` run
  from SSH, where an interactive shell's `php` is the right build (a non-interactive
  `ssh host command`, as the workflow runs it, gets it too).
- cPanel keeps empty `.ea-php-cli.cache` files under `~/.cpanel/ea-php-cli/` for each
  document-root path. They are cPanel's, the PHP version is account-wide, and new release
  folders need nothing.

**Verified 2026-10-16:** command line and web both PHP 8.5.11, all extensions present, Argon2id available.
**Rechecked 2026-12-04:** command line PHP 8.5.13.

## 4. Domains and document roots

| Hostname | Document root (relative to home) | Serves |
|---|---|---|
| `libbynaz.org`, `www.libbynaz.org` | `public_html` | The current live site, and the ChapelCore admin at `/admin` through the link `public_html/admin → ../chapelcore/prod/current/admin` (since 2026-12-09) |
| `test.libbynaz.org` | `chapelcore/test/current/web` | ChapelCore test site (and `/admin`) |
| `api.test.libbynaz.org` | `chapelcore/test/current/api/public` | ChapelCore test API |
| `api.libbynaz.org` | `chapelcore/prod/current/api/public` | ChapelCore production API |

- **Create:** cPanel → **Domains** → **Create A New Domain** → **Registered Domain** → enter
  the hostname → **untick "Share document root"** → document root *relative to home* (don't
  type `/home/…`) → **Submit**.
- **Change a document root:** Domains → **Manage** → **New Document Root** → **Update**.
  cPanel shows the new value at once, but the web server can take **1–3 minutes** to
  use it. When moving a folder, keep a temporary symlink at the old path until the
  sites answer from the new one (done for the ChurchOS → ChapelCore rename, 2026-10-17).
- The document-root folder must exist *before* creating the domain if it's a path through a
  symlink; otherwise cPanel creates a plain folder in the way.
- **`www.libbynaz.org` doesn't redirect** to `libbynaz.org`: it answers 200 from LiteSpeed
  (checked 2026-12-04). An admin opened on `www` is a different browser origin, so production's
  `CHAPELCORE_CORS_ORIGINS` lists **both** `https://libbynaz.org` and `https://www.libbynaz.org`
  (no redirect: it would change the old site's `.htaccess` rules; revisit at the cutover, 1.0.0).
- **`public_html/.htaccess`** (checked 2026-12-04) holds only cPanel's HTTPS-forcing block,
  repeated three times: no other rewrite, no single-page fallback and no rule for `/admin`. The
  old site is static (an `index.html`, `200.html` and `_nuxt/`), and `public_html/.well-known`
  exists. `public_html/.ssl-manager/` belongs to Namecheap's own SSL tool (§8).
- **The admin link** (made 2026-12-09, the only ChapelCore entry in `public_html`):
  `ln -sT ../chapelcore/prod/current/admin ~/public_html/admin`. It is relative, so it holds no
  user name, and `-T` makes it fail if anything named `admin` already exists (plain `ln -s` would
  put a link inside an existing `admin` folder). LiteSpeed serves it directly: `/admin` answers
  301 to `/admin/`, and `/admin/` 200 with `X-Robots-Tag: noindex` from the admin's own
  `.htaccess`. Keep a `public_html` backup (`tar czf ~/public_html-<date>.tar.gz -C ~ public_html`)
  before changing anything there.
- cPanel sets document-root folders to owner `<cpanel-user>`, group `nobody`, mode `750`.
- **Removing a domain** never deletes its files.
- The old 2025 test site is still in `~/test.libbynaz.org/`, unused.

## 5. ChapelCore folder layout on the server

```
~/chapelcore/<env>/                  <env> = test | prod
├── releases/<id>/                   <id> = 20261210T181500Z-a32ece2f1c3b (UTC time + 12-character commit)
│   ├── version.json · RELEASE       RELEASE holds the id; /health reports it
│   ├── apps/api/laravel/            Laravel + vendor (no dev packages, no tests; the archive holds no links)
│   │   ├── .env → ../../../../../shared/.env
│   │   ├── storage → ../../../../../shared/storage
│   │   └── public/.well-known → ../../../../../../shared/.well-known
│   ├── api → apps/api/laravel       so the document root stays current/api/public
│   ├── admin/                       the admin's static files + RELEASE
│   └── web/  (test only)            the site's static files + RELEASE, with web/admin → ../admin
│       └── .well-known → ../../../shared/.well-known
├── incoming/<id>/                   an upload in progress, removed when the deploy finishes
├── shared/.env (mode 600) · shared/storage/ · shared/.well-known/
├── .deploy.lock/                    exists while a deploy runs (holds the run id)
└── current → releases/<id>
```

This is the layout iteration 1.9's deploy script builds. The workflow has deployed test since
2026-12-07 and production since 2026-12-11 (production's first release was a hand deploy on
2026-12-09).

- **Switching releases** is one atomic rename:
  `ln -sfn releases/<new> current.next && mv -T current.next current`
- **Caching caveat:** after a switch, PHP keeps serving the *previous* release for up to
  **~2 minutes**, because of the realpath cache (`realpath_cache_ttl` 120 s, §3; OPcache itself
  notices changed files within about 2 seconds). A deploy therefore polls `/health` until the new
  **release id** answers (a version number can't tell two deploys apart), a rollback polls until
  the failed id no longer answers, and migrations must work with the previous release. Whether the lag really reaches two
  minutes: in the first workflow deploy to test (2026-12-07) the poll saw the new id on its
  first try, 0.76 s after the switch, so the lag didn't show. The poll still waits up to 3 minutes.
- **Release ids** are `<UTC time>-<12-character commit>`, so they sort by time and stay unique
  when a commit is deployed again. The deploy script refuses any other name. It keeps the
  newest five releases and never removes the one `current` points at, the one before it, or the one
  the last switch replaced (recorded in `.deploy.lock/previous` while the deploy runs, so a rollback
  still has somewhere to go when several failed releases are newer); folders with other names are
  left alone.
- **One deploy at a time:** the lock folder is created when a deploy starts and removed when it
  ends. A lock older than 30 minutes is reported, never broken silently. Before doing anything
  by hand in `~/chapelcore/<env>/`, check that `.deploy.lock` doesn't exist.
- Files are deployed with `755` folders and `644` files (the shell's default umask gives
  `775/664`), and with their real modification times, so OPcache sees them as new.
- **Why `shared/.well-known`:** the host's certificate tools write validation files into
  each document root's `.well-known/`. Inside a release they would vanish on the next deploy
  and renewals would fail.
- **Headers through links** (checked 2026-12-04 with test files in a spike release): a
  `.htaccess` in the test site's `web/` folder applies to everything under `/admin` too, even
  though the admin's real files sit beside `web/` and are reached through the link
  `web/admin → ../admin`; LiteSpeed picked the file up at once. **With the real files**
  (first deploy, 2026-12-07): `X-Robots-Tag: noindex` arrives on `/`, on `/admin/` and on a path
  that doesn't exist (`/admin/anything-deep`). That path answers **404**: there is no fallback to
  the admin's `index.html`, which is fine while the admin has one page. When the admin has routes
  (Phase 3), its `.htaccess` needs a rewrite to `index.html` for paths that aren't files. Both
  `web/.htaccess` and `admin/.htaccess` exist on test, so the header can't tell which one served
  it.
- **What is on the server now:** in each environment, `current` points at the release the last
  successful deploy made (its `/health` shows the id), beside the
  earlier releases `finish` keeps (see "Release ids" above), with `shared/` (`.env`, `.well-known`, `storage/`). Production has no
  `web/` (the old site keeps `/`). The spike releases and production's `placeholder` are gone.
  In `prod/`, `shared/` and `incoming/` are mode `775` (made over SSH, whose umask is `002`; their
  group is the account's own); `shared/.env` is `600`. How a release gets there, and how to roll one back
  by hand, is in [release.md](release.md).

## 6. Databases

| Environment | Database | User | Privileges |
|---|---|---|---|
| test | `<cpanel-user>_chapelcore_test` | `<cpanel-user>_cc_test` | ALL, on its own database only |
| prod | `<cpanel-user>_chapelcore_prod` | `<cpanel-user>_cc_prod` | ALL, on its own database only |

- Create in cPanel → **Database Wizard** / **MySQL Databases**. cPanel adds the `<cpanel-user>_` prefix.
- Passwords: generated in cPanel, kept in the owner's password manager, written only into
  `shared/.env` on the server. Never into git, chat or CI logs.
- Collation: phpMyAdmin → database → **Operations** → **Collation** → `utf8mb4_unicode_ci`
  → **Go**. Check it carefully: the neighboring entry (`utf8mb4_vietnamese_ci`) is easy to pick by mistake.
- Storage engine: the host's default is **MyISAM**, which can't hold ChapelCore's keys in utf8mb4
  (error 1071, "key was too long", checked 2026-12-07). Nothing to do by hand: the API's database
  configuration makes every table with InnoDB. A table made before that, such as the `migrations`
  table a failed first `migrate` leaves behind, must be dropped (`DROP TABLE migrations;` in
  phpMyAdmin) so the next `migrate` makes it again. Check with `SHOW TABLE STATUS;`: the `Engine`
  column says InnoDB.
- Check users and privileges without passwords: `uapi Mysql list_databases`,
  `uapi Mysql get_privileges_on_database user=… database=…`

## 7. TLS certificates (Let's Encrypt via acme.sh, PLAN D18)

**Why:** Namecheap's free "StandardSSL" is a **one-time, one-year promo per hostname**. It
never renews, and re-creating a domain doesn't trigger a new one (Namecheap support,
2026-10-12). The "Namecheap SSL" cPanel tool is only for purchased certificates. Let's
Encrypt is allowed on the plan, but Namecheap won't troubleshoot it, so this runbook is the support.

**Installed:** `acme.sh` **3.1.6** in `~/.acme.sh`, from the official release tarball:
```bash
curl -fsSL -o acme-3.1.6.tar.gz https://github.com/acmesh-official/acme.sh/archive/refs/tags/3.1.6.tar.gz
tar xzf acme-3.1.6.tar.gz && cd acme.sh-3.1.6 && ./acme.sh --install --home ~/.acme.sh
cd ~ && rm -rf acme.sh-3.1.6 acme-3.1.6.tar.gz
~/.acme.sh/acme.sh --set-default-ca --server letsencrypt   # default would be ZeroSSL
```
No account email is registered. Let's Encrypt no longer sends expiry emails; the doctor
check warns 30 days ahead instead.

**Issue and install a certificate** (validation file goes in the document root's `.well-known/`):
```bash
~/.acme.sh/acme.sh --issue -d <host> -w ~/<document-root>
~/.acme.sh/acme.sh --deploy -d <host> --deploy-hook cpanel_uapi
```
For `libbynaz.org`, one certificate covers both names:
`--issue -d libbynaz.org -d www.libbynaz.org -w ~/public_html`, then `--deploy -d libbynaz.org …`.

**Expect noise:** the deploy step prints a long Perl/Go stack trace from **Namecheap's own
post-install hooks** (`NcCustomHooks::SSL::NotifyChanges`, `hc_agent.token: no such file`).
It's harmless. The lines that matter are *"Successfully deployed certificate to 1 of 1 sites"*
and *"Success"*.

**Renewal:** automatic. The installer added one cron line (an exception to the single
ChapelCore cron entry until the Phase 3 scheduler exists):
```
9 4,10,16,22 * * * "/home/<cpanel-user>/.acme.sh"/acme.sh --cron --home "/home/<cpanel-user>/.acme.sh" > /dev/null
```
It renews about 30 days before expiry, choosing the date from Let's Encrypt's suggested window.

**Check:** `~/.acme.sh/acme.sh --list`, and from anywhere:
`echo | openssl s_client -connect <host>:443 -servername <host> | openssl x509 -noout -issuer -enddate`

| Hostname | First issued | First renewal | Expires |
|---|---|---|---|
| `test.libbynaz.org` | 2026-10-16 | 2026-12-16 | 2027-03-16 |
| `api.test.libbynaz.org` | 2026-10-16 | 2026-12-15 | 2027-03-15 |
| `api.libbynaz.org` | 2026-10-16 | 2026-12-16 | 2027-03-16 |
| `libbynaz.org` + `www` | 2026-10-16 | 2026-12-16 | 2027-03-16 |

**Where `acme.sh` renews into:** `grep -H Le_Webroot ~/.acme.sh/*/*.conf` shows the webroot stored
for each certificate. Each must be that name's document root (§4); for the ChapelCore names the
validation file then lands in `shared/.well-known` (§5). All four were right when checked on
2026-12-09.

**Checked from the host on 2026-12-04** (PHP opening `ssl://<host>:443` with peer and name
verification, the check `chapelcore:doctor` makes): it succeeds for all four names, so the
doctor can run on the server itself. `test.libbynaz.org`, `api.test.libbynaz.org` and
`api.libbynaz.org` present Let's Encrypt certificates expiring 2027-01-14. `libbynaz.org`
presented a **Sectigo** certificate expiring 2027-06-06, not the Let's Encrypt one `acme.sh`
issued.

**The first renewals** (2026-12-15 and 16): `~/.acme.sh/acme.sh --list` showed new dates for all
four certificates, and the `openssl s_client` command above showed the new ones on the three
ChapelCore names (checked 2026-12-23). `acme.sh` renewed the certificate for `libbynaz.org` and
`www` too, but both names still presented the Sectigo certificate expiring 2027-06-06.

## 8. Cron

| Entry | Purpose | Status |
|---|---|---|
| acme.sh (above) | Certificate renewal | ✅ installed 2026-10-16 |
| `*/5 * * * * /usr/local/bin/php ~/chapelcore/<env>/current/api/artisan chapelcore:heartbeat > /dev/null 2>&1` | ChapelCore heartbeat (later the scheduler), one per environment | ✅ test: added 2026-12-07; ✅ production: added 2026-12-09 |
| `*/5 * * * * ~/bin/ssl-manager cron` (as cPanel lists it) | Namecheap's own SSL tool (its files are in `public_html/.ssl-manager/`). Not ChapelCore's: leave it alone | Found 2026-12-09; not added by us |

Managed in cPanel → **Cron Jobs** (the acme.sh line shows there too).

- **Every 5 minutes is the shortest the host allows.** The Common Settings list starts at "Once Per
  Five Minutes", and the minute box rejects `*` and `*/1` ("You did not format the date and time
  settings correctly"). Choose **Once Per Five Minutes** and put only the command in the Command box:
  the preset fills the five schedule boxes, and a schedule pasted into the command makes cPanel
  fail with "bad command". The health check and the doctor therefore accept a heartbeat up to 10
  minutes old (DOMAIN-MODEL §4).

- **Use `/usr/local/bin/php`, not `php`.** Under cron, `php` is the `cgi-fcgi` build (§3).
  `/usr/local/bin/php` runs under cron: the first heartbeats arrived on test (2026-12-07) and
  production (2026-12-09).
- `> /dev/null 2>&1` keeps console output out of cPanel's cron emails. The command logs its own
  errors through ChapelCore's redacting logger, but if PHP itself fails to start the output is
  discarded, and the signs are the `scheduler` check in `/health` turning `degraded` and the
  doctor's `scheduler.heartbeat` check.

## 9. Phase 1 setup (done)

- ✅ Production deploy key `chapelcore-deploy-prod`, and `restrict` on it and on `chapelcore-deploy-test` (2026-12-07; §2)
- ✅ Production's `shared/` folders and `.env` (2026-12-09): `CHAPELCORE_CORS_ORIGINS` lists both origins and `CHAPELCORE_TRUSTED_PROXIES` stays empty (§1, §4). Test's since 2026-12-07
- ✅ Test's cron entry (2026-12-07); production's (2026-12-09) (§8)
- ✅ `public_html/admin` link (2026-12-09; §4)
- ✅ Test's `releases/spike-1` and `spike-2` removed (2026-12-07); production's `releases/placeholder` removed (2026-12-23), once `current` pointed at a workflow release
- ✅ The three ChapelCore certificates renewed (2026-12-15 and 16; §7)

**Recommended**

- [ ] Turn on cPanel **Two-Factor Authentication** for the owner's login. It is an account
  setting, not part of ChapelCore.
