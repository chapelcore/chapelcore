# Create the database

Each ChapelCore environment (test and the live site) has its own MariaDB database and its own
user, so a mistake in one can't touch the other.

## Steps

1. In cPanel open **Database Wizard** (or **MySQL Databases**).
2. Make a database. cPanel adds your account name in front, so `chapelcore_test` becomes
   `<cpanel-user>_chapelcore_test`.
3. Make a user for it. Let cPanel generate the password and put it straight into your password
   manager. It goes into one place only: the server's `shared/.env` file
   ([release runbook §6](../../runbooks/release.md)). Never put it in git, a chat or a log.
4. Give that user **ALL PRIVILEGES on that database only**.
5. Repeat with `chapelcore_prod` and its own user for the live site.

## Set the collation

The host's default collation is `latin1`, which ChapelCore can't use. In **phpMyAdmin**, open
the database, then **Operations**, then **Collation**, choose `utf8mb4_unicode_ci`, and press
**Go**. Read the name carefully: `utf8mb4_vietnamese_ci` sits right beside it and is easy to pick
by mistake.

## The storage engine needs nothing from you

This host's default engine, MyISAM, can't hold ChapelCore's keys in `utf8mb4`. The API tells
MariaDB to use InnoDB for every table it makes, so you don't set anything. The one exception is
a table left behind by a first `migrate` that failed before this was in place: drop the
`migrations` table in phpMyAdmin (`DROP TABLE migrations;`) so the next deploy creates it again.

## Check it worked

The [doctor](run-the-doctor.md)'s `database.charset` line says
`utf8mb4: the database and N tables`. To see the engines yourself, run `SHOW TABLE STATUS;` in
phpMyAdmin: the `Engine` column says InnoDB.
