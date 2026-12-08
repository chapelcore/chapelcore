# Create an API subdomain

ChapelCore's API can live at its own address (`api.example.org`) or under the site's address
(`example.org/api`). Libby Church uses the subdomain, and so does this article. Each address
needs its own folder to be served from, so it never shares one with the site.

## Steps

1. In cPanel open **Domains**, then **Create A New Domain**.
2. Choose **Registered Domain** and type the address, for example `api.test.example.org`.
3. **Untick "Share document root".** This is the step people miss.
4. For the document root, type a path **relative to your home folder** (don't start it with
   `/home/…`). For ChapelCore, the API's folder is the `api/public` folder inside the current
   release:

   | Address | Document root |
   |---|---|
   | `api.test.example.org` | `chapelcore/test/current/api/public` |
   | `api.example.org` | `chapelcore/prod/current/api/public` |

5. Submit. The DNS record for a subdomain is added for you.

If the document root goes through a link (as `current` does), make sure that link exists before
you create the domain; otherwise cPanel makes an ordinary folder in its place. Create the
folder and a placeholder first:

```bash
mkdir -p ~/chapelcore/test/releases/placeholder/api/public
ln -sfn releases/placeholder ~/chapelcore/test/current
```

(Your first deploy replaces `current`.)

## Changing a document root later

**Domains**, then **Manage**, then **New Document Root**, then **Update**. cPanel shows the new
value at once, but the web server can take 1 to 3 minutes to use it. If you move a folder, leave
a link at the old path until the site answers from the new one.

## Check it worked

```bash
curl -sI https://api.test.example.org/ | head -1
```

You get an HTTP status line (whatever it says, even an error, proves the address answers; a
secure `https://` answer needs the certificate article below). Then follow
[Set up automatic Let's Encrypt certificates](automatic-lets-encrypt-certificates.md) so it
answers over HTTPS.
