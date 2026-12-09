#!/bin/bash
# macOS Apple Silicon compatibility wrapper for the sandbox Project CLI.
set -euo pipefail

usage() {
    cat <<'HELP'
Usage:
  sandbox [PROJECT] [-it] [-v HOST:GUEST[:ro|rw]] [-- COMMAND [args...]]
  sandbox mount PROJECT HOST:GUEST[:ro|rw]
  sandbox mount -replace PROJECT HOST:GUEST[:ro|rw]
  sandbox mount -remove PROJECT GUEST
  sandbox status PROJECT
  sandbox --help

PROJECT is a host directory; omitted PROJECT means an ephemeral sandbox.
Project files/ is shared read-write at /home/work.
External mounts default to ro on macOS; specify :rw explicitly.
Mount changes require a stopped instance. Unsupported options are rejected.
HELP
}
fail() { printf 'sandbox: %s\n' "$*" >&2; exit 1; }
require_msb() { command -v msb >/dev/null 2>&1 || fail 'msb not found; install Microsandbox.'; }
require_jq() { command -v jq >/dev/null 2>&1 || fail 'jq not found; brew install jq.'; }

# Canonical project paths, not basenames, identify persistent instances.
resolve_project() {
    local input="$1" create="$2" digest
    [ -n "$input" ] || fail 'PROJECT must not be empty.'
    case "$input" in -* ) fail 'Prefix a project path beginning with - with ./.' ;; esac
    if [ "$create" = yes ]; then mkdir -p -- "$input"; fi
    project=$(cd -- "$input" && pwd -P) || fail "Project directory not found: $input"
    [ "$project" != / ] || fail 'The host root cannot be a project.'
    case "$project" in *:*|*$'\n'*) fail 'Project path cannot contain colon or newline.' ;; esac
    digest=$(printf '%s' "$project" | shasum -a 256)
    name="sandbox-${digest:0:24}"
}

check_guest() {
    case "$1" in
        /*) ;;
        *) fail 'Guest path must be absolute.' ;;
    esac
    case "$1" in
        /|*/|*//*|*:*|*$'\n'*) fail 'Guest path must be a canonical absolute path.' ;;
    esac
    case "$1/" in */../*|*/./*) fail 'Guest path must not contain . or .. components.' ;; esac
    case "$1" in
        /proc|/proc/*|/sys|/sys/*|/dev|/dev/*|/home|/home/work|/home/work/*|/workspace|/workspace/*|/tmp|/tmp/*|/exchange|/exchange/*)
            fail "Reserved guest mount path: $1" ;;
    esac
}

parse_mount() {
    local spec="$1" rest
    case "$spec" in *:*) ;; *) fail 'Use HOST:GUEST[:ro|rw].' ;; esac
    source=${spec%%:*}; rest=${spec#*:}
    case "$rest" in
        *:*) target=${rest%%:*}; mode=${rest#*:} ;;
        *) target="$rest"; mode=ro ;;
    esac
    case "$mode" in ro|rw) ;; *) fail 'Mount mode must be ro or rw.' ;; esac
    case "$source" in /*) ;; *) fail 'Host mount source must be absolute.' ;; esac
    case "$source" in /|*$'\n'*) fail 'Invalid host mount source.' ;; esac
    [ -d "$source" ] || [ -f "$source" ] || fail "Host path does not exist: $source"
    if [ -d "$source" ]; then
        source=$(cd -- "$source" && pwd -P) || fail 'Cannot resolve host directory.'
    else
        local parent
        parent=$(cd -- "$(dirname -- "$source")" && pwd -P) || fail 'Cannot resolve host directory.'
        source="$parent/$(basename -- "$source")"
    fi
    case "$source" in /|*:*|*$'\n'*) fail 'Invalid resolved host mount source.' ;; esac
    check_guest "$target"
    volume="$source:$target:$mode"
}

# Read the authoritative msb config rather than silently replacing an
# existing mapping or maintaining a second mount registry.
read_mounts() {
    require_jq
    inspection=$(msb inspect "$name" --format json) || fail "Cannot inspect project: $project"
    mounts=$(printf '%s\n' "$inspection" | jq -ce '
        (.config.spec // .config) |
        if type != "object" then error("unknown config format")
        elif (.mounts | type) == "array" then .mounts
        else error("unknown mounts format") end |
        if all(.[]; type == "object" and (.guest | type) == "string")
        then . else error("unknown mount entry format") end
    ') || fail 'Cannot read msb mount configuration; refusing to change it.'
}

require_stopped() {
    printf '%s\n' "$inspection" | jq -e '.status == "Stopped" or .status == "Created"' >/dev/null ||
        fail 'Exit all project sessions and stop the msb instance before changing mounts.'
}

change_mount() {
    local action="$1" spec="$2" count readonly
    if [ "$action" = remove ]; then
        target="$spec"; check_guest "$target"
    else
        parse_mount "$spec"
    fi
    read_mounts
    count=$(printf '%s\n' "$mounts" | jq -r --arg guest "$target" '[.[] | select(.guest == $guest)] | length')
    case "$action" in
        add)
            if [ "$count" -ne 0 ]; then
                readonly=false; [ "$mode" != ro ] || readonly=true
                if [ "$count" -eq 1 ] && printf '%s\n' "$mounts" | jq -e \
                    --arg guest "$target" --arg host "$source" --argjson ro "$readonly" \
                    'any(.[]; .guest == $guest and .host == $host and (.options.readonly // false) == $ro)' >/dev/null; then
                    return 0
                fi
                fail "Mount target already exists: $target; use sandbox mount -replace."
            fi ;;
        replace|remove)
            [ "$count" -eq 1 ] || fail "Mount target not found or ambiguous: $target" ;;
    esac
    require_stopped
    if [ "$action" = remove ]; then
        msb modify "$name" --volume-rm "$target"
    else
        if printf '%s\n' "$mounts" | jq -e --arg guest "$target" \
            'any(.[]; .guest != $guest and ((.guest | startswith($guest + "/")) or (.guest as $g | $guest | startswith($g + "/"))))' >/dev/null; then
            fail "Mount target overlaps an existing mount: $target"
        fi
        msb modify "$name" --volume "$volume"
    fi
}

case "${1:-}" in
    -h|--help) usage; exit 0 ;;
esac
require_msb
case "${1:-}" in
    status)
        [ "$#" -eq 2 ] || fail 'Usage: sandbox status PROJECT'
        resolve_project "$2" no
        exec msb inspect "$name" ;;
    mount)
        shift; action=add
        case "${1:-}" in
            -replace) action=replace; shift ;;
            -remove) action=remove; shift ;;
        esac
        [ "$#" -eq 2 ] || fail 'Usage: sandbox mount [-replace|-remove] PROJECT MOUNT'
        resolve_project "$1" no
        change_mount "$action" "$2"
        exit 0 ;;
    run|ls|inspect|stop|start|unmount|help|debug|completion|cleanup)
        fail "Unsupported subcommand: $1; use sandbox --help or ./<project>." ;;
esac

project_arg=; interactive=no; volume_count=0; specs=()
while [ "$#" -gt 0 ]; do
    case "$1" in
        --) shift; break ;;
        -it) interactive=yes; shift ;;
        -v)
            [ "$#" -ge 2 ] || fail '-v requires HOST:GUEST[:ro|rw].'
            parse_mount "$2"
            i=0; duplicate=no
            while [ "$i" -lt "$volume_count" ]; do
                prior="${specs[$i]}"; prior_target="${prior#*:}"; prior_target="${prior_target%:*}"
                if [ "$prior_target" = "$target" ]; then
                    [ "$prior" = "$volume" ] || fail "Conflicting -v target: $target"
                    duplicate=yes
                elif [[ "$target" == "$prior_target/"* || "$prior_target" == "$target/"* ]]; then
                    fail "Overlapping -v target: $target"
                fi
                i=$((i + 1))
            done
            if [ "$duplicate" = no ]; then
                specs[$volume_count]="$volume"; volume_count=$((volume_count + 1))
            fi
            shift 2 ;;
        -*) fail "Unsupported option: $1" ;;
        *)
            [ -z "$project_arg" ] || fail 'Only one PROJECT is allowed; put commands after --.'
            project_arg="$1"; shift ;;
    esac
done
if [ "$#" -eq 0 ]; then
    set -- /bin/bash
    interactive=yes
fi
args=(-c 2 -m 2G)
if [ "$interactive" = no ]; then args+=("--no-tty"); fi

if [ -n "$project_arg" ]; then
    resolve_project "$project_arg" yes
    [ ! -L "$project/files" ] || fail 'PROJECT/files must not be a symlink.'
    mkdir -p -- "$project/files"
    if msb inspect "$name" --format json >/dev/null 2>&1; then
        i=0
        while [ "$i" -lt "$volume_count" ]; do
            change_mount add "${specs[$i]}"
            i=$((i + 1))
        done
        # Reuse the saved instance without supplying new creation settings.
        args=("--name" "$name")
        if [ "$interactive" = no ]; then args+=("--no-tty"); fi
    else
        args+=("--name" "$name" "-v" "$project/files:/home/work:rw" "-w" "/home/work")
        i=0
        while [ "$i" -lt "$volume_count" ]; do
            args+=("-v" "${specs[$i]}"); i=$((i + 1))
        done
    fi
else
    i=0
    while [ "$i" -lt "$volume_count" ]; do
        args+=("-v" "${specs[$i]}"); i=$((i + 1))
    done
fi
exec msb run "${args[@]}" ubuntu:22.04 -- "$@"
