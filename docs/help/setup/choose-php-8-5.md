# Choose PHP 8.5 and its extensions

ChapelCore's API needs PHP 8.4 or newer and recommends 8.5. On cPanel you choose the version
and the extensions yourself.

## Steps

1. In cPanel open **PHP Tweaks** (it may be called **Select PHP Version** on other hosts).
2. Under **Account settings**, choose **8.5**. The version buttons elsewhere on the page only
   choose which version's extensions you are editing; they don't change the active version.
3. Open the extensions list **for 8.5** and turn on every one of these:

   `bcmath` `ctype` `curl` `dom` `fileinfo` `filter` `hash` `intl` `mbstring` `openssl`
   `pdo` `pdo_mysql` `session` `sodium` `tokenizer` `xml` `xmlwriter` `zip`, and **OPcache**.

   Gray, checked entries are built in and always on. If a pop-up says one "can't be enabled
   because it is built in", that's fine.

## Check it worked

With SSH on ([Turn on SSH](turn-on-ssh.md)):

```bash
php -v
php -r 'var_dump(defined("PASSWORD_ARGON2ID"));'
```

The first line shows PHP 8.5, and the second prints `bool(true)`. After your first deploy, the
[doctor](run-the-doctor.md) checks the version and every extension and tells you which one is
missing.

## If something is wrong

- **The version is right but an extension is missing:** extensions belong to one PHP version.
  Set the version first, then open that version's extension list.
- **`php` in a cron line behaves differently from `php` in your SSH session.** That is expected
  on this host; see [Add the ChapelCore cron job](add-the-cron-job.md).
