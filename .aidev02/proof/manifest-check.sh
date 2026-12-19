#!/usr/bin/env bash
# usage: manifest-check.sh [--candidate <checkout>] [--manifest-dir <dir>] [--upstream-tag <vX.Y.Z>]
# class: engine
# Checks the ownership manifest (schema ownership.v1, the manifest of the fork) of a candidate checkout.
# It reads <checkout>/<manifest-dir>/ownership.json (manifest-dir is relative to the checkout, default
# .aidev02, like sync-survive.sh) and the checkout's git history, package.json and mutation patches. It
# runs no code of the checkout: it uses git, jq and file reads only.
# Rules: the shape and the five behavior ids (ownership.validate.jq, found next to this script in config/
# or beside it); every non-merge commit of the range appears exactly once in a behavior's commits, in
# supporting.commits or in not_carried (a fork commit the port deliberately does not carry, with its reason;
# git history keeps it, so it still has to be accounted for), where the range is the non-merge commits of
# HEAD that are not reachable from any
# stable upstream tag (vX.Y.Z) merged into HEAD, and a commit whose changes all lie under
# .aidev02/ or in .github/workflows/orca-port-proof.yml is a manifest-infrastructure commit that needs no
# assignment; every assigned commit is a commit of the range; every commands entry names a script of
# package.json; every break.patch exists under <manifest-dir>/mutations/.
# --upstream-tag names the upstream tag being ported (it must be merged into HEAD and is reported as upstream_tag).
# Every stable tag merged into HEAD leaves the range, so the checkout must hold only upstream tags: a stable-looking
# tag that only the candidate repository holds would shrink the range, so the caller must drop such tags first.
# The checkout needs its full history and its upstream tags: a shallow checkout, or one without a stable
# upstream tag merged into HEAD, is blocked.
# Output: one ::error:: line per reason (sorted), then one line of JSON with sorted keys
# (schema orca-sync.manifest-check.v1), identical on a rerun of the same checkout.
# Exit: 0 valid, 1 blocked.
set -u
set -o pipefail

here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]:-$0}")" && pwd)
cand=. mdir=.aidev02 utag='' utag_set=0
errors=()
tag='' head='' assigned_n=0 excluded_n=0 range_n=0

finish() {
  local status=valid rc=0 e json
  if [ "${#errors[@]}" -gt 0 ]; then status=blocked rc=1; fi
  json=$(printf '%s\n' "${errors[@]+"${errors[@]}"}" | jq -R -s 'split("\n") | map(select(length > 0)) | unique')
  while IFS= read -r e; do
    [ -n "$e" ] && printf '::error::%s\n' "$e"
  done < <(jq -r '.[]' <<< "$json")
  jq -S -c -n --argjson errors "$json" --arg status "$status" --arg tag "$tag" --arg head "$head" \
    --argjson assigned "$assigned_n" --argjson excluded "$excluded_n" --argjson range "$range_n" \
    '{schema: "orca-sync.manifest-check.v1", status: $status, upstream_tag: $tag, head: $head,
      range_commits: $range, assigned_commits: $assigned, excluded_commits: $excluded, errors: $errors}'
  exit "$rc"
}
block() { errors+=("$1"); }
stop() { block "$1"; finish; }

while [ $# -gt 0 ]; do
  case $1 in
    --candidate) [ $# -ge 2 ] || stop "--candidate needs a folder"; cand=$2; shift 2 ;;
    --manifest-dir) [ $# -ge 2 ] || stop "--manifest-dir needs a folder"; mdir=$2; shift 2 ;;
    --upstream-tag) [ $# -ge 2 ] || stop "--upstream-tag needs a tag"; utag=$2; utag_set=1; shift 2 ;;
    *) stop "unknown argument: $1 (usage: manifest-check.sh [--candidate <checkout>] [--manifest-dir <dir>] [--upstream-tag <vX.Y.Z>])" ;;
  esac
done
# An option that was given must be a real tag, an empty value included: it must not fall back to the default baseline.
if [ "$utag_set" = 1 ] && ! [[ $utag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then stop "--upstream-tag must be a stable tag vX.Y.Z: '$utag'"; fi
command -v jq > /dev/null 2>&1 || { echo "::error::jq is required"; exit 1; }
command -v git > /dev/null 2>&1 || stop "git is required"

validator=''
for v in "$here/config/ownership.validate.jq" "$here/ownership.validate.jq"; do
  [ -f "$v" ] && { validator=$v; break; }
done
[ -n "$validator" ] || stop "ownership.validate.jq is missing next to manifest-check.sh"

candidate=$(cd "$cand" 2> /dev/null && pwd) || stop "candidate checkout not found: $cand"
git -C "$candidate" rev-parse --git-dir > /dev/null 2>&1 || stop "not a git checkout: $candidate"
manifest=$candidate/$mdir/ownership.json
[ -f "$manifest" ] || stop "no manifest at $mdir/ownership.json"
jq -e . "$manifest" > /dev/null 2>&1 || stop "$mdir/ownership.json is not valid JSON"
head=$(git -C "$candidate" rev-parse HEAD 2> /dev/null) || stop "the checkout has no commit"

# Shape.
shape=$(jq -c -f "$validator" "$manifest" 2> /dev/null) || stop "ownership.validate.jq failed on the manifest"
while IFS= read -r e; do block "$e"; done < <(jq -r '.[]' <<< "$shape")

# commands name package.json scripts.
if [ -f "$candidate/package.json" ] && jq -e . "$candidate/package.json" > /dev/null 2>&1; then
  while IFS=$'\t' read -r key name; do
    jq -e --arg n "$name" '.scripts | objects | .[$n] | strings | length > 0' "$candidate/package.json" > /dev/null 2>&1 \
      || block "commands.$key names script $name, which package.json does not have"
  done < <(jq -r '.commands | objects | to_entries[] | select(.value | type == "string" and length > 0) | "\(.key)\t\(.value)"' "$manifest")
else
  block "the candidate has no readable package.json"
fi

# break.patch files exist under <manifest-dir>/mutations/.
while IFS=$'\t' read -r id patch; do
  [[ $patch =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || continue
  [ -f "$candidate/$mdir/mutations/$patch" ] || block "$id: break.patch $patch is not under $mdir/mutations/"
done < <(jq -r '.behaviors | arrays | .[] | objects | select((.break | type) == "object" and (.break.patch | type) == "string") | "\(.id)\t\(.break.patch)"' "$manifest")

# Commit range.
if [ "$(git -C "$candidate" rev-parse --is-shallow-repository 2> /dev/null)" = true ]; then
  block "the checkout is shallow: manifest-check.sh needs the full history and the upstream tags"
else
  tag=$(git -C "$candidate" tag --merged HEAD 2> /dev/null | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -n 1)
  if [ -n "$utag" ]; then
    # The caller names the upstream tag being ported, so a stable-looking tag that only the candidate repository holds
    # cannot become the baseline and shrink the range.
    tag=$(git -C "$candidate" tag --merged HEAD 2> /dev/null | grep -xF -- "$utag" | sed -n 1p || true)
  fi
  if [ -z "$tag" ] && [ -n "$utag" ]; then
    block "the upstream tag $utag is not merged into HEAD: manifest-check.sh needs the full history and the upstream tags"
  elif [ -z "$tag" ]; then
    block "no stable upstream tag (vX.Y.Z) is merged into HEAD: manifest-check.sh needs the full history and the upstream tags"
  else
    mapfile -t merged < <(git -C "$candidate" tag --merged HEAD | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$')
    mapfile -t range < <(git -C "$candidate" rev-list --no-merges HEAD "${merged[@]/#/^refs/tags/}" | LC_ALL=C sort)
    range_n=${#range[@]}
    declare -A in_range=() is_infra=()
    for c in "${range[@]}"; do
      in_range[$c]=1
      mapfile -t paths < <(git -C "$candidate" diff-tree --no-commit-id --name-only -r --no-renames "$c")
      infra=0
      if [ "${#paths[@]}" -gt 0 ]; then
        infra=1
        for p in "${paths[@]}"; do
          case $p in
            .aidev02/* | .github/workflows/orca-port-proof.yml) ;;
            *) infra=0; break ;;
          esac
        done
      fi
      [ "$infra" = 1 ] && is_infra[$c]=1
    done
    declare -A assigned=()
    while IFS= read -r c; do
      [ -n "$c" ] || continue
      assigned[$c]=1
      [ -n "${in_range[$c]:-}" ] || block "commit $c is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)"
    done < <(jq -r '[(.behaviors | arrays | .[] | objects | .commits | arrays | .[] | strings), (.supporting | objects | .commits | arrays | .[] | strings), (.not_carried | arrays | .[] | objects | .commit | strings)] | .[]' "$manifest")
    assigned_n=${#assigned[@]}
    for c in "${range[@]}"; do
      if [ -n "${is_infra[$c]:-}" ]; then
        excluded_n=$((excluded_n + 1))
      elif [ -z "${assigned[$c]:-}" ]; then
        block "commit $c is never assigned to a behavior, to supporting or to not_carried"
      fi
    done
  fi
fi
finish
