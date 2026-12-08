#!/bin/sh
# rollback.sh — point `current` back at the release a deploy replaced.
# Why: the way back must not depend on the script that just failed, so this is its own
# file: two commands and the checks that keep a bad argument from breaking the site. The
# workflow sends it over SSH from its own checkout (nothing uploaded, so it works even when
# the upload didn't), and the runbook gives the same two commands for a hand rollback
# (phase-1.md §6.7 "Rollback").
# How it connects: deploy.yml runs `ssh … "sh -s -- <env> <old target>" < rollback.sh`, where
# <old target> is where `current` pointed before the switch, which the workflow's `current`
# step reads (`releases/<name>`, which may be `releases/placeholder`). Afterwards the
# workflow polls until the failed release's id no longer answers.
#
#   rollback.sh test|prod releases/<name>
set -eu
umask 022
LC_ALL=C
export LC_ALL

refuse() {
  printf 'rollback.sh: %s\n' "$*" >&2
  exit 2
}

[ $# -eq 2 ] || refuse "usage: rollback.sh test|prod releases/<name>"
case $1 in test | prod) ;; *) refuse "the environment is test or prod, not '$1'" ;; esac
[ -n "${HOME:-}" ] || refuse "HOME is not set"
name=${2#releases/}
[ "$name" != "$2" ] || refuse "the target must be releases/<name>, not '$2'"
case $name in '' | .* | *[!A-Za-z0-9._-]*) refuse "'$2' is not a release folder name" ;; esac

cd "$HOME/chapelcore/$1"
[ -d "releases/$name" ] || refuse "releases/$name does not exist"

ln -sfn "releases/$name" current.next
mv -T current.next current
