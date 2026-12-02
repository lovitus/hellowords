#!/usr/bin/env bash
proof="$RUNNER_TEMP/photo-proof"
mkdir -p "$proof"

record_exit() {
  local name="$1" status=0
  shift
  "$@" >"$proof/$name.log" 2>&1 || status=$?
  printf '%s\n' "$status" >"$proof/$name.exit"
  return "$status"
}
