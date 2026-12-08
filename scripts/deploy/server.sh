#!/bin/sh
# server.sh — the deploy steps that run on the host: prepare, switch and finish.
# Why: the host has no Node and no Composer, so what turns an uploaded archive into a
# release (unpack, link `shared/`, run the doctor and the migrations, point `current` at
# it, tidy up) is a short POSIX shell script. The deploy job uploads it next to the archive
# and checks both checksums before running it, so it always matches the release it deploys
# (phase-1.md §6.7 "server.sh").
# How it connects: deploy.yml runs `sh server.sh prepare|switch|finish <env> <id>` over SSH
# with the files in ~/chapelcore/<env>/incoming/<id>/; the hand deploy in the runbook runs
# the same commands. Moving `current` back is not here: see rollback.sh.
#
#   prepare <env> <id>  take the lock, unpack into releases/<id>, link shared/, run the
#                       doctor and then the migrations from the new release, and mark the
#                       release `.prepared`. On any failure the release is removed.
#                       `current` is never touched. The lock stays held until `finish`.
#   switch <env> <id>   print what `current` points at, then point it at releases/<id> in
#                       one rename. Only a `.prepared` release, and only when `current`
#                       is a `releases/<name>` link that rollback.sh can restore.
#                       Stdout carries only that old target.
#   finish <env> <id>   remove incoming/<id> and, when this run holds the lock and no
#                       prepare of it is still alive, keep the newest 5 releases (and the
#                       one `switch` replaced) and free the lock. Safe to run after any
#                       failure, and it can be sent as a script: sh -s -- finish <env> <id>.
#
# <env> is test or prod: the folder under ~/chapelcore/. Nothing outside it is touched.
# A run that is killed, not failed, leaves releases/<id> without its `.prepared` marker: a
# new prepare of that id starts over, and `switch` refuses it.
set -eu
umask 022
LC_ALL=C
export LC_ALL

say() { printf 'server.sh: %s\n' "$*" >&2; }
die() { say "$*"; exit 1; }
refuse() { say "$*"; exit 2; }

# A release id: <UTC time>-<12-character commit>, as phase-1.md §6.7 and build-release.mjs
# define it. No `/`, no `..`, nothing a path could be made of.
valid_id() {
  case $1 in
    [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) return 0 ;;
    *) return 1 ;;
  esac
}

# The only form of `current` that switch accepts and that rollback.sh can put back:
# `releases/<name>`, with a plain name (letters, digits, `.`, `_`, `-`, not starting with `.`).
rollback_target() {
  name=${1#releases/}
  [ "$name" != "$1" ] || return 1
  case $name in '' | .* | *[!A-Za-z0-9._-]*) return 1 ;; esac
}

[ $# -eq 3 ] || refuse "usage: server.sh prepare|switch|finish test|prod <release id>"
command=$1
env=$2
id=$3
case $command in prepare | switch | finish) ;; *) refuse "unknown command '$command' (prepare, switch or finish)" ;; esac
case $env in test | prod) ;; *) refuse "the environment is test or prod, not '$env'" ;; esac
valid_id "$id" || refuse "'$id' is not a release id (<UTC time>-<12-character commit>)"
[ -n "${HOME:-}" ] || refuse "HOME is not set"

base="$HOME/chapelcore/$env"
releases="$base/releases"
shared="$base/shared"
lock="$base/.deploy.lock"
target="$releases/$id"
[ -d "$base" ] || die "$base does not exist"

# Tells two attempts of one workflow run apart ("Re-run failed jobs" reuses the run id).
run_token="${GITHUB_RUN_ID:-manual}-${GITHUB_RUN_ATTEMPT:-1}"
case $run_token in *[!A-Za-z0-9-]*) run_token=manual-1 ;; esac

# Remove a folder, even one made read-only; `chmod -R` and `rm -rf` never follow a link. A
# failure is reported and does not stop the caller, so the lock is always freed.
remove_tree() {
  chmod -R u+rwX "$1" 2> /dev/null || true
  rm -rf "$1" || say "could not remove $1"
}

# Reads the lock's holder file: holder_id, holder_run (run=<token>) and holder_pid.
read_holder() {
  holder_id=
  holder_run=
  holder_pid=
  if [ -f "$lock/holder" ]; then
    read -r holder_id holder_run holder_pid _rest < "$lock/holder" || true
    holder_pid=${holder_pid#pid=}
  fi
}

pid_alive() {
  case $1 in '' | *[!0-9]*) return 1 ;; esac
  kill -0 "$1" 2> /dev/null
}

# One deploy at a time: mkdir is atomic. A lock that is old is reported and never broken.
take_lock() {
  if mkdir "$lock" 2> /dev/null; then
    if ! printf '%s run=%s pid=%s started=%s\n' "$id" "$run_token" "$$" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$lock/holder"; then
      rmdir "$lock"
      die "could not write the lock's holder file"
    fi
    return 0
  fi
  [ -d "$lock" ] || die "could not create $lock"
  say "another deploy holds the lock: $(cat "$lock/holder" 2> /dev/null || echo 'no holder file')"
  if [ -n "$(find "$lock" -maxdepth 0 -mmin +30 2> /dev/null)" ]; then
    say "the lock is older than 30 minutes. If that deploy is dead, remove $lock yourself; nothing here breaks a lock."
  fi
  exit 1
}

# link <what the link says> <where it goes>: never into a folder that is already there.
link() {
  if [ -e "$2" ] || [ -L "$2" ]; then
    die "$2 is in the archive, but the server makes that link"
  fi
  ln -s "$1" "$2"
}

claimed=0
on_prepare_exit() {
  status=$?
  if [ "$status" -ne 0 ] && [ "$claimed" -eq 1 ]; then
    remove_tree "$target.partial"
    remove_tree "$target"
    say "prepare failed: releases/$id removed, current untouched"
  fi
}

prepare() {
  archive="$base/incoming/$id/$id.tar.gz"
  [ -f "$archive" ] || die "$archive is missing"
  [ -f "$shared/.env" ] || die "$shared/.env is missing: create it first (the runbook has the template)"
  take_lock
  if [ -e "$target" ] || [ -L "$target" ]; then
    if [ -d "$target" ] && [ ! -L "$target" ] && [ ! -e "$target/.prepared" ]; then
      say "releases/$id was never finished (an earlier prepare was killed): starting over"
      remove_tree "$target"
    else
      die "releases/$id already exists; it is left alone"
    fi
  fi
  claimed=1
  trap on_prepare_exit EXIT

  mkdir -p "$releases"
  remove_tree "$target.partial"
  mkdir "$target.partial"
  say "unpacking $id"
  tar -xzf "$archive" -C "$target.partial" || die "the archive could not be unpacked"
  chmod 755 "$target.partial"
  mv "$target.partial" "$target"

  # Laravel's whole storage tree, so a first deploy needs nothing made by hand.
  for dir in app/private app/public framework/cache/data framework/sessions framework/views logs; do
    mkdir -p "$shared/storage/$dir"
  done
  mkdir -p "$shared/.well-known"

  # The links of phase-1.md §10, relative so the whole folder can move.
  link ../../../../../shared/.env "$target/apps/api/laravel/.env"
  link ../../../../../shared/storage "$target/apps/api/laravel/storage"
  link ../../../../../../shared/.well-known "$target/apps/api/laravel/public/.well-known"
  link apps/api/laravel "$target/api"
  if [ -d "$target/web" ]; then
    link ../admin "$target/web/admin"
    link ../../../shared/.well-known "$target/web/.well-known"
  fi

  # php's output goes to stderr: stdout is for what a caller captures.
  say "doctor"
  (cd "$target" && php api/artisan chapelcore:doctor >&2) || die "the doctor reported a problem"
  say "migrate"
  (cd "$target" && php api/artisan migrate --force >&2) || die "the migration failed"
  : > "$target/.prepared"
  say "$id is ready; current is untouched. Next: switch."
}

switch() {
  if [ -L "$target" ] || [ ! -d "$target" ]; then
    die "releases/$id is not a release folder"
  fi
  [ -e "$target/.prepared" ] || die "releases/$id was never finished (no .prepared marker): run prepare again"
  old=$(readlink "$base/current") || die "$base/current is not a link, so there is nothing to roll back to"
  rollback_target "$old" || die "current points at '$old', which rollback.sh could not restore (it must be releases/<name>): fix the link first"
  # Before the switch, so the caller has it even if the connection drops right after.
  printf '%s\n' "$old"
  # The release being replaced is what a rollback goes back to, so finish must not prune it,
  # however many newer releases are failed ones. Only this deploy's lock may hold the record.
  read_holder
  if [ "$holder_id" = "$id" ] && [ "$holder_run" = "run=$run_token" ]; then
    printf '%s\n' "$old" > "$lock/previous" || say "could not record $old in the lock"
  fi
  cd "$base" > /dev/null
  ln -sfn "releases/$id" current.next
  mv -T current.next current
  say "current now points at releases/$id (it was $old)"
}

# Keep the newest 5 release folders (the ones named like an id), and never the folder
# `current` points at, the one just older than it, or the one this deploy's switch replaced
# (recorded in the lock). Other names stay. When `current` is not a plain releases/<name>
# link, nothing is removed.
prune() {
  old=$(readlink "$base/current" 2> /dev/null) || old=
  if ! rollback_target "$old"; then
    say "current is not a plain releases/<name> link: no release removed"
    return 0
  fi
  current_name=${old#releases/}
  previous_name=
  recorded=
  if [ -f "$lock/previous" ]; then
    read -r recorded < "$lock/previous" || true
  fi
  if [ -n "$recorded" ] && rollback_target "$recorded"; then
    previous_name=${recorded#releases/}
  fi
  set -f
  names=$(ls -1 "$releases" | sort -r)
  count=0
  after_current=0
  for name in $names; do
    if ! valid_id "$name" || [ -L "$releases/$name" ] || [ ! -d "$releases/$name" ]; then
      continue
    fi
    count=$((count + 1))
    protected=$after_current
    after_current=0
    if [ "$name" = "$current_name" ]; then
      protected=1
      after_current=1
    fi
    if [ "$name" = "$previous_name" ]; then
      protected=1
    fi
    if [ "$count" -le 5 ] || [ "$protected" -eq 1 ]; then
      continue
    fi
    remove_tree "$releases/$name"
    say "removed releases/$name"
  done
  set +f
}

finish() {
  read_holder
  if [ "$holder_id" = "$id" ]; then
    if pid_alive "$holder_pid"; then
      say "a prepare of $id is still running (pid $holder_pid): left everything alone"
      return 0
    fi
    if [ "$holder_run" != "run=$run_token" ]; then
      say "the lock belongs to another run of $id ($holder_run): left everything alone"
      return 0
    fi
  fi
  remove_tree "$base/incoming/$id"
  if [ "$holder_id" != "$id" ]; then
    say "the lock is not held by $id: left the releases and the lock alone"
    return 0
  fi
  prune
  for partial in "$releases"/*.partial; do
    if [ -d "$partial" ]; then
      remove_tree "$partial"
    fi
  done
  rm -f "$lock/holder" "$lock/previous"
  rmdir "$lock"
  say "finished $id"
}

case $command in
  prepare) prepare ;;
  switch) switch ;;
  finish) finish ;;
esac
