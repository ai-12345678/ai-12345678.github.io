#!/bin/bash
# macOS Apple Silicon wrapper for Microsandbox (Bash 3.2 compatible).
set -euo pipefail

usage() {
    cat <<'HELP'
Usage:
  sandbox [NAME]                         Open a persistent Ubuntu shell (default: demo)
  sandbox run [NAME]                      Same as above
  sandbox mount NAME HOST_PATH GUEST_PATH [ro|rw]
  sandbox unmount NAME GUEST_PATH
  sandbox ls
  sandbox inspect [NAME]
  sandbox stop [NAME]
  sandbox --help

Creation defaults: Ubuntu 22.04, 2 vCPU, 2G memory.
Mount defaults to rw; use ro to protect host files.
Exit the sandbox shell before changing mounts. Existing instances retain their configuration.
HELP
}

fail() { printf 'sandbox: %s\n' "$*" >&2; exit 1; }

require_msb() {
    command -v msb >/dev/null 2>&1 || fail 'msb not found; install Microsandbox and configure PATH.'
}

require_flag() {
    local help
    help=$(msb modify --help 2>&1) || fail 'This msb version does not support modify. Upgrade Microsandbox.'
    printf '%s\n' "$help" | grep -Eq "(^|[[:space:],])$1([[:space:]=,]|$)" || \
        fail "This msb version does not support $1. Upgrade Microsandbox."
}

check_name() {
    case "$1" in
        ''|[-.]*|*[!a-zA-Z0-9_.-]*) fail 'Invalid sandbox name; use letters, numbers, underscores, dots or hyphens.' ;;
    esac
}

check_guest() {
    case "$1" in
        /) fail 'Refusing to mount or unmount the guest root directory.' ;;
        /*) ;;
        *) fail 'Guest path must be absolute.' ;;
    esac
    case "$1" in *:*) fail 'Guest path cannot contain a colon.' ;; esac
    case "$1/" in */../*|*/./*) fail 'Guest path must not contain . or .. components.' ;; esac
}

run_shell() {
    local name="$1"
    check_name "$name"
    exec msb run --name "$name" -c 2 -m 2G ubuntu:22.04 -- bash
}

case "${1:-}" in
    -h|--help|help) usage; exit 0 ;;
esac
require_msb

case "${1:-}" in
    '') run_shell demo ;;
    run)
        [ "$#" -le 2 ] || fail 'Usage: sandbox run [NAME]'
        run_shell "${2:-demo}" ;;
    mount)
        [ "$#" -ge 4 ] && [ "$#" -le 5 ] || fail 'Usage: sandbox mount NAME HOST_PATH GUEST_PATH [ro|rw]'
        name="$2"; source="$3"; target="$4"; mode="${5:-rw}"
        check_name "$name"; check_guest "$target"
        case "$mode" in ro|rw) ;; *) fail 'Mount mode must be ro or rw.' ;; esac
        [ -d "$source" ] || [ -f "$source" ] || fail "Host path is not an existing file or directory: $source"
        # Resolve relative paths without requiring GNU realpath on macOS.
        case "$source" in /*) ;; *) source="$PWD/$source" ;; esac
        case "$source" in *:*) fail 'Host path cannot contain a colon.' ;; esac
        require_flag --volume
        exec msb modify "$name" --volume "$source:$target:$mode" ;;
    unmount)
        [ "$#" -eq 3 ] || fail 'Usage: sandbox unmount NAME GUEST_PATH'
        check_name "$2"; check_guest "$3"
        require_flag --volume-rm
        exec msb modify "$2" --volume-rm "$3" ;;
    ls)
        [ "$#" -eq 1 ] || fail 'Usage: sandbox ls'
        exec msb ls ;;
    inspect|stop)
        [ "$#" -le 2 ] || fail "Usage: sandbox $1 [NAME]"
        check_name "${2:-demo}"
        exec msb "$1" "${2:-demo}" ;;
    -*) fail 'Unknown option; see sandbox --help.' ;;
    *)
        [ "$#" -eq 1 ] || fail 'Usage: sandbox [NAME]'
        run_shell "$1" ;;
esac
