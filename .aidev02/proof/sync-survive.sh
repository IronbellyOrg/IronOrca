#!/usr/bin/env bash
# usage: sync-survive.sh --break <behavior-id> [--candidate <checkout>] [--manifest-dir <dir>]
# class: candidate
# Breaks one behavior of the ownership manifest on purpose and reports whether its tests notice:
# runs the baseline test run on the untouched candidate checkout, applies the behavior's break.patch
# (from <manifest-dir>/mutations/), runs the compile and typecheck commands of the manifest, runs the
# mutated test run with the JSON reporter, restores the checkout and prints one mutation.json entry
# (schema orca-sync.mutation.v1: sorted keys, at most 64 KiB). Exit 0 for every result (the result is
# data: killed, stale, invalid or survived); exit 1 only for an unusable checkout or manifest.
# The checkout must be a git checkout whose package.json holds the scripts that the manifest's
# commands name. A script runs as its package.json body with the test files and the vitest reporter
# options appended (--reporter=json --outputFile=<path>); no package manager is needed.
# <manifest-dir> is relative to the checkout (default: the manifest folder of the fork).
set -u
set -o pipefail

die() { echo "sync-survive: $*" >&2; exit 1; }

# said LABEL FILE: what a failing command printed (its last 20 lines, each cut at 300 characters) goes to stderr as
# "sync-survive: <LABEL> said: <line>", a fixed prefix so that a line can never be read as a workflow command. Nothing is printed for an empty file.
# A credential in a url (user:password@ and a query value of a token, key, secret, password, auth or signature name, percent-encoded names included) is
# masked BEFORE the cut, so that no cut can leave a piece of it (a best effort by name, not a guarantee for every secret). Only the output of a command that failed is said, never a passing one, and never text of a pull request or an issue.
said() {
  [ -s "${2:-}" ] || return 0
  tail -n 20 "$2" | sed -E -e 's#(://)[^/@[:space:]]*@#\1***@#g' \
    -e 's#([?&;][A-Za-z0-9_.%-]*(token|key|secret|password|passwd|auth|signature|sig)[A-Za-z0-9_.%-]*=)[^&[:space:]]*#\1***#Ig' | cut -c1-300 | while IFS= read -r l; do
    printf 'sync-survive: %s said: %s\n' "${1//[$'\n\r']/ }" "$l" >&2
  done
}

id='' cand=. mdir=.aidev02
while [ $# -gt 0 ]; do
  case $1 in
    --break) [ $# -ge 2 ] || die "--break needs a behavior id"; id=$2; shift 2 ;;
    --candidate) [ $# -ge 2 ] || die "--candidate needs a folder"; cand=$2; shift 2 ;;
    --manifest-dir) [ $# -ge 2 ] || die "--manifest-dir needs a folder"; mdir=$2; shift 2 ;;
    *) die "unknown argument: $1 (usage: sync-survive.sh --break <behavior-id> [--candidate <checkout>] [--manifest-dir <dir>])" ;;
  esac
done
[ -n "$id" ] || die "usage: sync-survive.sh --break <behavior-id> [--candidate <checkout>] [--manifest-dir <dir>]"
command -v jq > /dev/null 2>&1 || die "jq is required"
command -v git > /dev/null 2>&1 || die "git is required"

candidate=$(cd "$cand" 2> /dev/null && pwd) || die "candidate checkout not found: $cand"
git -C "$candidate" rev-parse --git-dir > /dev/null 2>&1 || die "not a git checkout: $candidate"
original_head=$(git -C "$candidate" rev-parse --verify HEAD) || die "candidate has no commit"
# Cleanup may discard only command output, never pre-existing edits or untracked files.
initial_status=$(git -C "$candidate" status --porcelain=v1 --untracked-files=all) || die "cannot inspect candidate"
[ -z "$initial_status" ] || die "candidate must be clean (including nonignored untracked files)"
manifest=$candidate/$mdir/ownership.json
{ [ -f "$manifest" ] && jq -e . "$manifest" > /dev/null 2>&1; } || die "no valid manifest at $manifest"
[ -f "$candidate/package.json" ] || die "no package.json in the candidate checkout"
entry=$(jq -c --arg id "$id" '[.behaviors[]? | select(.id == $id)] | first // empty' "$manifest")
[ -n "$entry" ] || die "behavior $id is not in the manifest"
patch=$(jq -r '.break.patch // empty' <<< "$entry")
mapfile -t expect < <(jq -r '.break.expect_fail[]?' <<< "$entry")

script_body() { jq -r --arg n "$1" '.scripts[$n] // empty' "$candidate/package.json"; }
cmd_name() { jq -r --arg k "$1" '.commands[$k] // empty' "$manifest"; }
for k in compile typecheck test_json; do
  name=$(cmd_name "$k")
  [ -n "$name" ] || die "the manifest has no commands.$k"
  [ -n "$(script_body "$name")" ] || die "package.json has no script $name (commands.$k)"
done

# run_script <script name> [args...]: the package.json script body in the checkout; returns its exit status. Both streams go to
# $tmp/script.out (the caller says them with `said` when the step must be explained; a failing test run is data and is not said).
run_script() {
  local name=$1 body
  shift
  body=$(script_body "$name")
  ( cd "$candidate" && PATH="$candidate/node_modules/.bin:$PATH" bash -c "$body \"\$@\"" sync-survive "$@" ) > "$tmp/script.out" 2>&1
}

# run_tests <report path>: the test files of the expect_fail ids, vitest JSON reporter. Failing tests are data.
run_tests() {
  local -a files
  mapfile -t files < <(printf '%s\n' "${expect[@]}" | sed 's/::.*//' | LC_ALL=C sort -u)
  run_script "$(cmd_name test_json)" "${files[@]}" --reporter=json --outputFile="$1"
  return 0
}

# statuses <report>: lines "<test file>::<full name><TAB><status>"; nothing when the report is missing or unreadable.
statuses() {
  [ -s "$1" ] || return 0
  jq -r --arg root "$candidate" '
    .testResults[]?
    | (.name | if startswith($root + "/") then ltrimstr($root + "/") else . end) as $f
    | .assertionResults[]? | "\($f)::\(.fullName)\t\(.status)"' "$1" 2> /dev/null
}

tmp=$(mktemp -d -t sync-survive-XXXXXX) || die "cannot create a scratch folder"
patchfile=$candidate/$mdir/mutations/$patch
applied=false
# Restore baseline and mutated command side effects, not only the applied patch. Ignored build caches stay.
# A command that committed, reset or switched branches is undone first: HEAD goes back to the starting branch
# (or the starting detached commit), so later --break runs on the same checkout start from the same commit.
# shortcut: only HEAD and the files are restored; a branch or tag that a command created stays. Upgrade if a
# manifest command is ever allowed to create refs.
original_ref=$(git -C "$candidate" symbolic-ref -q HEAD)
restore_tree() {
  local status
  if [ "$(git -C "$candidate" rev-parse HEAD)" != "$original_head" ] || [ "$(git -C "$candidate" symbolic-ref -q HEAD)" != "$original_ref" ]; then
    if [ -n "$original_ref" ]; then
      git -C "$candidate" checkout -f -q "${original_ref#refs/heads/}" || return 1
      git -C "$candidate" reset -q --hard "$original_head" || return 1
    else
      git -C "$candidate" checkout -f -q --detach "$original_head" || return 1
    fi
  fi
  git -C "$candidate" restore --source="$original_head" --staged --worktree -- . || return 1
  git -C "$candidate" clean -fd --quiet -- . || return 1
  status=$(git -C "$candidate" status --porcelain=v1 --untracked-files=all) || return 1
  [ -z "$status" ]
}
restore() {
  restore_tree || { echo "sync-survive: could not restore candidate" >&2; exit 1; }
  rm -rf "$tmp"
}
trap restore EXIT
trap 'exit 130' INT TERM

# Baseline: the expect_fail tests must pass on the untouched checkout.
baseline_ok=true
[ "${#expect[@]}" -gt 0 ] || baseline_ok=false
run_tests "$tmp/baseline.json"
declare -A base_status=()
while IFS=$'\t' read -r tid status; do base_status[$tid]=$status; done < <(statuses "$tmp/baseline.json")
for tid in "${expect[@]}"; do
  [ "${base_status[$tid]:-}" = passed ] || baseline_ok=false
done

restore_tree || die "could not restore the baseline checkout"
compile_exit=null typecheck_exit=null completed=false
failed=()
if [ -z "$patch" ]; then
  echo "sync-survive: behavior $id has no break.patch in the manifest" >&2
elif [ ! -f "$patchfile" ]; then
  echo "sync-survive: the break patch of $id is not a file: $mdir/mutations/${patch:0:200}" >&2
elif git -C "$candidate" apply --check --whitespace=nowarn "$patchfile" 2> "$tmp/apply.err"; then
  git -C "$candidate" apply --whitespace=nowarn "$patchfile" 2> "$tmp/apply.err" && applied=true || said "git apply" "$tmp/apply.err"
else
  said "git apply --check" "$tmp/apply.err"
fi
if [ "$applied" = true ]; then
  run_script "$(cmd_name compile)"; compile_exit=$?
  [ "$compile_exit" = 0 ] || said "the compile command" "$tmp/script.out"
  run_script "$(cmd_name typecheck)"; typecheck_exit=$?
  [ "$typecheck_exit" = 0 ] || said "the typecheck command" "$tmp/script.out"
  if [ "$compile_exit" = 0 ] && [ "$typecheck_exit" = 0 ]; then
    run_tests "$tmp/mutated.json"
    if [ -s "$tmp/mutated.json" ] && jq -e '.testResults | type == "array"' "$tmp/mutated.json" > /dev/null 2>&1; then
      completed=true
      mapfile -t failed < <(statuses "$tmp/mutated.json" | awk -F'\t' '$2 == "failed" { print $1 }' | LC_ALL=C sort -u)
    fi
  fi
fi
restore_tree || die "could not restore the checkout after the break patch of $id"

# The result. killed needs every expect_fail id to pass on the baseline and to fail on the mutated run;
# anything that did not run cleanly is never killed.
if [ "$applied" != true ]; then
  result=invalid
elif [ "$compile_exit" != 0 ] || [ "$typecheck_exit" != 0 ]; then
  result=invalid
elif [ "$baseline_ok" != true ]; then
  result=stale
elif [ "$completed" != true ]; then
  result=invalid
else
  result=killed
  declare -A failed_set=()
  for tid in "${failed[@]}"; do failed_set[$tid]=1; done
  for tid in "${expect[@]}"; do
    [ -n "${failed_set[$tid]:-}" ] || result=survived
  done
fi

# emit <count>: the entry with at most <count> failed ids; the entry is kept under 64 KiB.
emit() {
  local json='[]'
  if [ "$1" -gt 0 ]; then json=$(printf '%s\n' "${failed[@]:0:$1}" | jq -R . | jq -s .); fi
  jq -S -n --arg behavior "$id" --argjson applied "$applied" --argjson ce "$compile_exit" --argjson te "$typecheck_exit" \
    --argjson ok "$baseline_ok" --argjson completed "$completed" --arg result "$result" --argjson failed "$json" \
    '{behavior: $behavior, applied: $applied, compile_exit: $ce, typecheck_exit: $te,
      baseline: {expect_fail_passed: $ok}, mutated: {failed_ids: $failed, completed: $completed}, result: $result}'
}
n=${#failed[@]}
out=$(emit "$n")
while [ "$(printf '%s' "$out" | wc -c)" -gt 65536 ] && [ "$n" -gt 0 ]; do
  n=$((n / 2))
  out=$(emit "$n")
done
printf '%s\n' "$out"
