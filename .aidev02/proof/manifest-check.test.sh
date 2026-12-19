#!/usr/bin/env bash
# usage: manifest-check.test.sh   (MANIFEST_CHECK=<checker> overrides the checker under test; test-only switch)
# class: engine
# Builds a tiny history in a private temp folder (no network) and checks manifest-check.sh against it:
# two diverging upstream releases (v1.0.0 with a side commit S, v1.1.0 without S) merged into a fork with one real
# fork commit F1 and one manifest-infrastructure commit F2. It keeps running after a failed case, prints the case,
# the expected and the actual exit code, the expected substrings and the checker's complete output for each failure,
# and exits 1 when any check failed, else 0.
set -u
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]:-$0}")" && pwd)
chk=${MANIFEST_CHECK:-$here/manifest-check.sh}
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
command -v jq > /dev/null 2>&1 && command -v git > /dev/null 2>&1 || { echo "jq and git are required"; exit 1; }
tmp=$(mktemp -d /tmp/manifest-check-test.XXXXXXXX)
trap 'rm -rf "$tmp"' EXIT
checks=0 failed=0

g() { git -C "$1" "${@:2}" > /dev/null 2>&1 || { echo "setup failed: git ${*:2} in $1"; exit 1; }; }

# manifest <first-behavior commits json> <supporting commits json> > file
manifest() {
  jq -n --argjson c "$1" --argjson s "$2" '
    def b($id; $commits): {id: $id, title: $id, commits: $commits, files: [], live: [], sensitive: false, known_conflicts: [],
      tests: {recipe: ["t.ts::\($id)"], survival: [], e2e: []}, break: {patch: "p.patch", expect_fail: ["t.ts::\($id)"]}};
    {schema: "aidev02.ownership.v1", schema_version: 1, min_recipe_tests: 0,
     commands: {install: "i", compile: "c", typecheck: "t", test_json: "j"},
     behaviors: [b("agent-sleep"; $c), b("defaults-and-floating-workspace"; []), b("loopback-bind"; []), b("mobile-pairing"; []), b("session-search"; [])],
     rows: [], supporting: {commits: $s, reason: "test"}, not_carried: [], retired: [], gap_table: []}'
}

# history: U0 (package.json) <- rel1 (S, tag v1.0.0); U0 <- rel2 (T, tag v1.1.0, no S); fork: U0 <- F1 <- F2, merges v1.0.0 then v1.1.0
base=$tmp/base
mkdir "$base" && git init -q "$base" && git -C "$base" symbolic-ref HEAD refs/heads/fork || exit 1
echo '{"scripts":{"i":"x","c":"x","t":"x","j":"x"}}' > "$base/package.json"
echo u0 > "$base/u0.txt"; g "$base" add -A; g "$base" commit -q -m U0; U0=$(git -C "$base" rev-parse HEAD)
g "$base" checkout -q -b rel1; echo s > "$base/s.txt"; g "$base" add -A; g "$base" commit -q -m S; S=$(git -C "$base" rev-parse HEAD); g "$base" tag v1.0.0
g "$base" checkout -q -b rel2 "$U0"; echo t > "$base/t.txt"; g "$base" add -A; g "$base" commit -q -m T; g "$base" tag v1.1.0
g "$base" checkout -q fork; g "$base" reset -q --hard "$U0"
echo f > "$base/app.txt"; g "$base" add -A; g "$base" commit -q -m F1; F1=$(git -C "$base" rev-parse HEAD)
mkdir -p "$base/.aidev02/mutations"; echo p > "$base/.aidev02/mutations/p.patch"
manifest "[\"$F1\"]" '[]' > "$base/.aidev02/ownership.json"
g "$base" add -A; g "$base" commit -q -m F2; F2=$(git -C "$base" rev-parse HEAD)
g "$base" merge -q --no-ff -m m1 v1.0.0; g "$base" merge -q --no-ff -m m2 v1.1.0

# fresh <name>: a full private copy of the base repository (history, tags, manifest)
fresh() { rm -rf "$tmp/$1"; cp -a "$base" "$tmp/$1"; echo "$tmp/$1"; }
# check <name> <want exit code> <repo> <checker args> -- <substrings that must all appear in the output>
check() {
  local name=$1 want=$2 repo=$3; shift 3
  local args=() subs=()
  while [ $# -gt 0 ] && [ "$1" != "--" ]; do args+=("$1"); shift; done
  shift; subs=("$@")
  local out rc ok=1 s
  out=$(bash "$chk" --candidate "$repo" "${args[@]+"${args[@]}"}" 2>&1); rc=$?
  [ "$rc" = "$want" ] || ok=0
  for s in "${subs[@]}"; do grep -qF -- "$s" <<< "$out" || ok=0; done
  checks=$((checks + 1))
  if [ "$ok" = 1 ]; then echo "PASS $name"; else
    failed=$((failed + 1))
    echo "FAIL $name"; echo "  expected exit code: $want, actual exit code: $rc"
    for s in "${subs[@]}"; do echo "  expected substring: $s"; done
    echo "  checker output:"; sed 's/^/    /' <<< "$out"
  fi
}

r=$(fresh c1);  check "old-release side commit (--upstream-tag v1.1.0): valid, S needs no assignment" 0 "$r" --upstream-tag v1.1.0 -- '"status":"valid"' '"range_commits":2' '"assigned_commits":1' '"excluded_commits":1'
r=$(fresh c2);  check "default baseline (no --upstream-tag): valid" 0 "$r" -- '"status":"valid"'
r=$(fresh c3);  manifest '[]' '[]' > "$r/.aidev02/ownership.json"
check "unassigned real fork commit: blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $F1 is never assigned"
r=$(fresh c4);  manifest "[\"$F1\"]" "[\"$F1\"]" > "$r/.aidev02/ownership.json"
check "commit assigned twice: blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $F1 is assigned more than once"
r=$(fresh c5);  manifest "[\"$F1\"]" "[\"$S\"]" > "$r/.aidev02/ownership.json"
check "assigned commit outside the range (S): blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $S is not a non-merge commit of the range"
r=$(fresh c6);  echo x > "$r/.aidev02/x"; echo y >> "$r/app.txt"; g "$r" add -A; g "$r" commit -q -m M; M=$(git -C "$r" rev-parse HEAD)
check "mixed infrastructure and application commit: blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $M is never assigned"
rm -rf "$tmp/shallow"; git clone -q --depth 1 "file://$base" "$tmp/shallow" 2> /dev/null || { echo "setup failed: shallow clone"; exit 1; }
check "shallow checkout: blocked" 1 "$tmp/shallow" --upstream-tag v1.1.0 -- "the checkout is shallow"
rm -rf "$tmp/notags"; git clone -q --no-tags "file://$base" "$tmp/notags" 2> /dev/null || { echo "setup failed: no-tags clone"; exit 1; }
check "missing upstream tag, with --upstream-tag: blocked" 1 "$tmp/notags" --upstream-tag v1.1.0 -- "the upstream tag v1.1.0 is not merged into HEAD"
check "missing upstream tag, no --upstream-tag: blocked" 1 "$tmp/notags" -- "no stable upstream tag (vX.Y.Z) is merged into HEAD"
r=$(fresh c9);  g "$r" tag v9.9.9 "$F1"
check "fork-only tag kept in the checkout: blocked (F1 falls out of the range)" 1 "$r" --upstream-tag v1.1.0 -- "commit $F1 is not a non-merge commit of the range"
git -C "$r" tag -l | xargs git -C "$r" tag -d > /dev/null 2>&1; g "$r" fetch -q --no-tags --prune "$base" '+refs/tags/*:refs/tags/*'
check "fork-only tag dropped and the upstream tags re-imported as the proof workflow does: valid" 0 "$r" --upstream-tag v1.1.0 -- '"status":"valid"' '"range_commits":2'

echo "checks: $checks, failed: $failed"
[ "$failed" -eq 0 ]
