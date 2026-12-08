# Find an error by its reference code

When something goes wrong, ChapelCore shows a short **reference code** instead of technical
details, for example `0WH4-VT07`. The same code is written next to the full details in the
server's log, so you can find exactly what happened without anyone having to describe it.

## Where you see one

- On an error message in the admin or the site: "Something went wrong. Reference: 0WH4-VT07".
- In the `X-Request-Id` header of any response from the API.
- In `meta.requestId` of a response from the API.

A code is always written as eight characters in two groups of four, with the hyphen. If someone
sends you one, ask them to copy it exactly.

## Find it in the log

Over SSH, search the log folder for it:

```bash
grep -r '0WH4-VT07' ~/chapelcore/test/shared/storage/logs/
```

(Use `prod` for the live site.) Each day has its own file, `chapelcore-YYYY-MM-DD.log`, with one
line of JSON per entry. A line holds the time, the level, the message, the code (as
`requestId`) and, for a crash, the exception with its file, line and a trace.

If nothing is found:

- Check you typed the code exactly, including the hyphen (letters I, L, O and U are never used,
  so `0` is the digit zero).
- A code from a request that wasn't an error may have no log line: only errors and accepted error
  reports are logged.
- The code may be older than the log files kept. Search all of them, as the command above does.

## What the log never holds

Passwords, tokens, secret settings, prayer text and personal data are removed before anything is
written, so a line is safe to paste into a bug report.

## Try it

On the admin's status page, the **Test error reporting** button sends a harmless error and shows
its reference code. Search for that code with the command above and you should find one entry.
