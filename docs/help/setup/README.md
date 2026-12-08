# Setting up ChapelCore on cPanel hosting

These articles walk through the one-time setup of a cPanel shared host (written for Namecheap
Stellar Business, which Libby Church uses). They are the plain-language version of
[the hosting runbook](../../runbooks/hosting.md); the release process itself is in
[the release runbook](../../runbooks/release.md).

Wherever you see `<cpanel-user>` or `<server-ip>`, use your own account's values: they are on
cPanel's home page. Do the steps in this order.

1. [Choose PHP 8.5 and its extensions](choose-php-8-5.md)
2. [Turn on SSH](turn-on-ssh.md)
3. [Create an API subdomain](create-an-api-subdomain.md)
4. [Set up automatic Let's Encrypt certificates](automatic-lets-encrypt-certificates.md)
5. [Create the database](create-the-database.md)
6. [Add a deploy SSH key](add-a-deploy-ssh-key.md)

   Then make the server's `shared/.env` and deploy once: [release runbook, sections 6 and
   7](../../runbooks/release.md). The next three articles need that first deploy.

7. [Add the ChapelCore cron job](add-the-cron-job.md)
8. [Run the doctor and read its output](run-the-doctor.md)
9. [Find an error by its reference code](find-an-error-by-its-reference-code.md)
