# Turn on SSH

ChapelCore's deploys and your own checks on the server use SSH, a secure way to run commands on
the host. cPanel keeps it off until you turn it on.

## Steps

1. In cPanel open **Manage Shell** and turn on **Enable SSH access**. Opening only the **SSH
   Access** page is not enough: without this switch the server answers "Shell access is not
   enabled on your account!".
2. On your own computer, make a key for yourself if you don't have one:

   ```bash
   ssh-keygen -t ed25519 -C "me@my-computer"
   cat ~/.ssh/id_ed25519.pub
   ```

   The second command prints your **public** key (one line). Never share the file without
   `.pub`.
3. In cPanel open **SSH Access**, then **Manage SSH Keys**, then **Import Key**. Give it a name,
   paste only the public key (leave the private key and passphrase boxes empty), and import it.
4. Next to the new key choose **Manage**, then **Authorize**.
5. Connect. Namecheap uses port 21098:

   ```bash
   ssh -p 21098 <cpanel-user>@<server-ip>
   ```

   The first time, SSH shows the server's fingerprint. Compare it with the one in your hosting
   account's records before typing `yes`.

## Check it worked

You get a shell prompt on the server, and `ls ~` lists your home folder. Type `exit` to leave.

## Tip

Add an alias to `~/.ssh/config` on your computer so you can type `ssh cc-host`:

```
Host cc-host
    HostName <server-ip>
    Port 21098
    User <cpanel-user>
    IdentityFile ~/.ssh/id_ed25519
```
