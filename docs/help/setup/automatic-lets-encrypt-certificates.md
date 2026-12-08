# Set up automatic Let's Encrypt certificates

Every ChapelCore address must be served over HTTPS, and the certificate must renew by itself.
Namecheap's free certificate is a one-time, one-year offer for each address and never renews, so
ChapelCore uses Let's Encrypt, which is free and renews automatically through a small tool
called `acme.sh`. Namecheap won't help troubleshoot it, which is why this article exists.

Do this after [Turn on SSH](turn-on-ssh.md) and after each address exists
([Create an API subdomain](create-an-api-subdomain.md)).

## Install the tool (once)

Check the current release number at <https://github.com/acmesh-official/acme.sh/releases> and use
it in place of `3.1.6` below. On the server:

```bash
curl -fsSL -o acme-3.1.6.tar.gz https://github.com/acmesh-official/acme.sh/archive/refs/tags/3.1.6.tar.gz
tar xzf acme-3.1.6.tar.gz && cd acme.sh-3.1.6 && ./acme.sh --install --home ~/.acme.sh
cd ~ && rm -rf acme.sh-3.1.6 acme-3.1.6.tar.gz
~/.acme.sh/acme.sh --set-default-ca --server letsencrypt
```

The last line matters: without it the tool uses a different provider.

## Get a certificate for an address

`<host>` is the address, such as `api.example.org`, and `<document-root>` is the folder cPanel
serves it from, written relative to your home folder:

```bash
~/.acme.sh/acme.sh --issue -d <host> -w ~/<document-root>
~/.acme.sh/acme.sh --deploy -d <host> --deploy-hook cpanel_uapi
```

For a main site that also answers on `www`, one certificate covers both:
`--issue -d example.org -d www.example.org -w ~/public_html`.

**Expect a long error-looking message** from the second command. It comes from Namecheap's own
hooks and is harmless. Look for "Successfully deployed certificate to 1 of 1 sites" and "Success".

## Renewal

The installer added one line to your cron jobs, so renewal needs nothing from you. It renews
about 30 days before a certificate expires. Let's Encrypt doesn't send expiry emails; the
[doctor](run-the-doctor.md) warns you 30 days ahead instead.

## Check it worked

```bash
~/.acme.sh/acme.sh --list
echo | openssl s_client -connect <host>:443 -servername <host> 2>/dev/null | openssl x509 -noout -issuer -enddate
```

The issuer names Let's Encrypt and the end date is about three months away. After the first
renewal date passes, run the same commands to see new dates.
