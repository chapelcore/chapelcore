# Add a deploy SSH key (and keep `restrict` on it)

GitHub uploads each release to your host with its own SSH key, separate from your personal one.
Test and the live site get separate keys, so either can be revoked alone.

## Make the key (on your computer)

```bash
ssh-keygen -t ed25519 -N '' -C chapelcore-deploy-test -f ~/.ssh/chapelcore-deploy-test
cat ~/.ssh/chapelcore-deploy-test.pub
```

(Use `chapelcore-deploy-prod` for the live site's key.) The `.pub` file is the public half and is
safe to paste. The other file is the private half: it goes only into a GitHub secret.

## Authorize it in cPanel

1. **SSH Access**, then **Manage SSH Keys**, then **Import Key**.
2. Name it exactly as above, paste the **public** key only, import.
3. **Manage**, then **Authorize**.

## Put `restrict` in front of it

cPanel writes the key's line without any restrictions. `restrict` turns off port forwarding and
terminals for the key; commands and file copies still work, which is all a deploy needs. Do this
after **every** Authorize, including when you replace a key, because authorizing again removes it.

1. Connect with your own key and open `~/.ssh/authorized_keys` in an editor.
2. Put `restrict ` (with a space after it) at the start of the line that ends in
   `chapelcore-deploy-test`. The key's name is the last word of its line.
3. Check each deploy key's line (only the keys you have made so far exist). This prints each
   line's number and its first word:

   ```bash
   grep -n 'chapelcore-deploy' ~/.ssh/authorized_keys | cut -d' ' -f1
   ```

   The word is `restrict` for each.
4. Check the key still works, from your computer, with a command and a small file copy (the
   deploy uses both):

   ```bash
   ssh -p 21098 -i ~/.ssh/chapelcore-deploy-test <cpanel-user>@<server-ip> true
   echo hi > /tmp/restrict-check
   scp -P 21098 -i ~/.ssh/chapelcore-deploy-test /tmp/restrict-check <cpanel-user>@<server-ip>:restrict-check
   ssh -p 21098 <cpanel-user>@<server-ip> rm restrict-check
   ```

Nothing in the deploy can check that `restrict` is there, so this step is yours.

## Give GitHub the key

In the repository, **Settings**, then **Environments**, then `test` (or `production`), then
**Environment secrets**. The deploy needs five, in each environment:

| Secret | Value |
|---|---|
| `DEPLOY_SSH_KEY` | The private key file, whole |
| `DEPLOY_SSH_HOST` | `<server-ip>` |
| `DEPLOY_SSH_PORT` | `21098` |
| `DEPLOY_SSH_USER` | `<cpanel-user>` |
| `DEPLOY_SSH_KNOWN_HOSTS` | The server's host line, below |

Get the host line and check its fingerprint against the one your host publishes before using it:

```bash
ssh-keyscan -p 21098 -t ed25519 <server-ip> > /tmp/known-hosts
ssh-keygen -lf /tmp/known-hosts
```

The file's single line (`[<server-ip>]:21098 ssh-ed25519 AAAA…`) is the secret's value. With the
GitHub command line, `gh secret set DEPLOY_SSH_KEY --env test < ~/.ssh/chapelcore-deploy-test`
reads the file without showing it. Delete the temporary file afterwards.

## To revoke a key

Delete it in cPanel, **Manage SSH Keys**.

## One limit to know

Both keys sign in as the same cPanel account, which also owns the live site's files. A leaked
test key can reach them. The deploy keeps the key out of any job that runs anything installed from npm or Composer, and
deploys to the live site only after your approval, but one hosting account can't fully separate
two environments.
