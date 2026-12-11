# Add the ChapelCore cron job

ChapelCore does its background work from one scheduled command. Right now it records a
heartbeat, which the health page and the doctor use to tell that the schedule is running.

## Steps

1. Deploy once first, so the folder `~/chapelcore/<env>/current/api/` exists with `artisan` in it
   ([release runbook](../../runbooks/release.md)).
2. In cPanel open **Cron Jobs**.
3. Under **Common Settings** choose **Once Per Five Minutes**. This is the shortest interval the
   host allows: the minute box rejects `*` and `*/1`.
4. In the **Command** box put only the command, and leave the schedule boxes as the preset
   filled them (a schedule pasted into the command makes cPanel say "bad command"):

   ```
   /usr/local/bin/php ~/chapelcore/test/current/api/artisan chapelcore:heartbeat > /dev/null 2>&1
   ```

   For the live site, use `prod` in place of `test`.
5. Add the job.

## Why the full path to PHP

Under cron, plain `php` is a different build (`cgi-fcgi`) from the one in your SSH session, and
it can print web headers or fail. `/usr/local/bin/php` is the command-line build.

## Check it worked

Within about ten minutes, `https://api.test.example.org/health` shows the `scheduler` check as
`ok`. The check allows a heartbeat up to 10 minutes old, to cover a five-minute schedule. Until
the first run it says `degraded`.

## If it stays `degraded`

- The command's output goes to `/dev/null`, so run the same command by hand over SSH and read
  what it prints.
- Check the path: after a deploy, `current` is a link to the newest release, and the command
  follows it.
- The [doctor](run-the-doctor.md)'s `scheduler.heartbeat` line says when the last heartbeat was.
