2344d82115a664cca58bfc913c9e7e5db6e3d083
Review one task for spec compliance.

Task brief: ## Task 4: Add the history test .aidev02/proof/manifest-check.test.sh

Depends on: Task 1
Covers: REQ-36001, REQ-36004, REQ-36005

Create `.aidev02/proof/manifest-check.test.sh` with `set -u`, a failure counter, `trap` cleanup of a private `mktemp -d` folder, git identity and `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1` set for every git call, no network, and no write outside the temp folder. It tests the checker given by the variable `MANIFEST_CHECK`, default the file `manifest-check.sh` beside the test; the variable is a test-only switch, not a checker flag. Read `.aidev02/proof/ownership.validate.jq` first: the minimal manifest the test writes with `jq -n` must satisfy it (five behavior ids, `supporting` with a reason, `not_carried`, `commands` naming scripts of the test repo's `package.json`, and the `break.patch` files under `mutations/`). History built by the test: an upstream root commit U0 with `package.json`; branch rel1 adds a side commit S and is tagged v1.0.0; branch rel2 starts at U0, adds a commit T, is tagged v1.1.0 and does not contain S; the fork starts at U0, adds one real fork commit F1 that changes `app.txt`, adds an infrastructure-only commit F2 holding `.aidev02/ownership.json` and `.aidev02/mutations/p.patch`, and merges v1.0.0 and then v1.1.0 with `--no-ff`. The manifest assigns F1 to the first behavior. For each case the test rewrites the working-tree manifest with a `jq` filter (the checker reads the file, not git), runs the checker, and compares the exit code and a fixed substring of the output. The test keeps running after a failed case and counts it. For each failed case it prints the case name, the expected and the actual exit code, the expected substring and the complete output of the checker (the `::error::` lines and the JSON line); at the end it prints the number of failed cases and exits non-zero when that number is above 0, and 0 otherwise.

Cases, each its own check in the test:

- Case old-release side commit: `--upstream-tag v1.1.0` ends valid with S not assigned, range_commits 2 (F1 and F2), assigned_commits 1 and excluded_commits 1 (F2); today's checker counts range_commits 3 here and blocks on S.
- Case default tag: the same repository without `--upstream-tag` ends valid.
- Case unassigned real commit: F1 removed from the manifest ends blocked with "is never assigned".
- Case duplicate: F1 also in `supporting.commits` ends blocked with "is assigned more than once".
- Case out of range: S assigned in `supporting.commits` ends blocked with "is not a non-merge commit of the range".
- Case mixed commit: a commit that changes both `.aidev02/x` and `app.txt` ends blocked with "is never assigned".
- Case shallow history: a `--depth 1` clone via a `file://` URL ends blocked with "is shallow".
- Case missing tag: a clone made with `--no-tags` ends blocked with "is not merged into HEAD" when `--upstream-tag` is given, and with "no stable upstream tag" when it is not.
- Case fork-only tag: a tag v9.9.9 on F1 and kept in the checkout ends blocked (the assigned commit falls out of the range), and after the test deletes local tags and re-imports v1.0.0 and v1.1.0, as the proof workflow does, the same repository ends valid.
  Acceptance criteria:
  T4.AC1: `bash .aidev02/proof/manifest-check.test.sh` ends with exit code 0 and prints one pass line per case above; the output is saved to `./artifacts/t4-new-checker.log`.
  T4.AC2: Old checker proof. Make a scratch folder under `/tmp` and save in it, side by side, two files made with `git show` from `origin/aidev02`: `.aidev02/proof/manifest-check.sh` and `.aidev02/proof/ownership.validate.jq` (the checker looks for its validator only in `config/` or beside itself, so a lone copy stops every case with "ownership.validate.jq is missing next to manifest-check.sh"). `MANIFEST_CHECK=<scratch folder>/manifest-check.sh bash .aidev02/proof/manifest-check.test.sh` ends with a non-zero exit code. `./artifacts/t4-old-checker.log` holds the output of that run (written with a redirect, not through a pipe) and the exit code as its last line, and shows the case old-release side commit as failed with the checker's own output: the line `::error::commit <id of S> is never assigned to a behavior, to supporting or to not_carried` and the JSON field range_commits with the value 3. No line of the log contains `ownership.validate.jq is missing`. The scratch folder is removed after the log is saved. This shows the test fails on the current checker because of S, and passes on the fixed one.
  T4.AC3: The test leaves no folder behind in `/tmp` and no file in the worktree (`git status --short` shows only the new test file besides the other tasks' changes), and `shellcheck` is not required but `bash -n .aidev02/proof/manifest-check.test.sh` passes.
  T4.AC4: The new file holds only paths under `.aidev02/`, so the checker treats a commit that adds it as a manifest-infrastructure commit that needs no assignment; `pnpm check:changed` runs once at the end and passes (or its failures are listed as unrelated to these four files).
  Global constraints: - Scope is exactly four files: `.aidev02/proof/manifest-check.sh`, `.github/workflows/orca-port-proof.yml`, `.aidev02/ownership.json` and the new `.aidev02/proof/manifest-check.test.sh`. No new checker flag, no new manifest field, no other refactor, no change to `.aidev02/proof/ownership.validate.jq`.
- The checker and its test use `bash`, `git` and `jq` only. The checker runs no code of the checkout it checks.
- Scratch work happens under `/tmp` in a folder this run creates. The folder `/tmp/porter-crash.w8Jsa9JO/ironorca` is a read-only source of the upstream tags v1.4.295 to v1.4.299: copy its git data into the scratch folder, never write to it. Its copy is a partial clone, so build merges in a full copy of its git data, not in a fresh clone of it.
- Textual merge conflicts of a scratch merge may be resolved to the fork side, because the checker reads only the commit history, `ownership.json` and the scripts of `package.json`.
- Evidence files that tasks write go under `./artifacts/` in this package and are committed. Do not stage `.dev/issues/` or `.dev/troubleshoot/`. Do not commit, push, open a pull request or merge in this plan; the commit and pull request steps follow it.
- Any commit that touches `.dev/` later needs its own `supporting.commits` entry in `.aidev02/ownership.json`, added by a following manifest-only commit, and the manifest stays oxfmt-clean. This is a note for the commit step, not a task.
  Start sha: 2344d82115a664cca58bfc913c9e7e5db6e3d083
  Diff against the start snapshot:
  --- new untracked file .aidev02/proof/manifest-check.test.sh (full contents) ---
  #!/usr/bin/env bash

# usage: manifest-check.test.sh (MANIFEST_CHECK=<checker> overrides the checker under test; test-only switch)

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
mkdir "$base" && git init -q -b fork "$base" || exit 1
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
echo "FAIL $name"; echo " expected exit code: $want, actual exit code: $rc"
for s in "${subs[@]}"; do echo " expected substring: $s"; done
echo " checker output:"; sed 's/^/ /' <<< "$out"
fi
}

r=$(fresh c1); check "old-release side commit (--upstream-tag v1.1.0): valid, S needs no assignment" 0 "$r" --upstream-tag v1.1.0 -- '"status":"valid"' '"range_commits":2' '"assigned_commits":1' '"excluded_commits":1'
r=$(fresh c2); check "default baseline (no --upstream-tag): valid" 0 "$r" -- '"status":"valid"'
r=$(fresh c3); manifest '[]' '[]' > "$r/.aidev02/ownership.json"
check "unassigned real fork commit: blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $F1 is never assigned"
r=$(fresh c4); manifest "[\"$F1\"]" "[\"$F1\"]" > "$r/.aidev02/ownership.json"
check "commit assigned twice: blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $F1 is assigned more than once"
r=$(fresh c5); manifest "[\"$F1\"]" "[\"$S\"]" > "$r/.aidev02/ownership.json"
check "assigned commit outside the range (S): blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $S is not a non-merge commit of the range"
r=$(fresh c6); echo x > "$r/.aidev02/x"; echo y >> "$r/app.txt"; g "$r" add -A; g "$r" commit -q -m M; M=$(git -C "$r" rev-parse HEAD)
check "mixed infrastructure and application commit: blocked" 1 "$r" --upstream-tag v1.1.0 -- "commit $M is never assigned"
rm -rf "$tmp/shallow"; git clone -q --depth 1 "file://$base" "$tmp/shallow" 2> /dev/null || { echo "setup failed: shallow clone"; exit 1; }
check "shallow checkout: blocked" 1 "$tmp/shallow" --upstream-tag v1.1.0 -- "the checkout is shallow"
rm -rf "$tmp/notags"; git clone -q --no-tags "file://$base" "$tmp/notags" 2> /dev/null || { echo "setup failed: no-tags clone"; exit 1; }
check "missing upstream tag, with --upstream-tag: blocked" 1 "$tmp/notags" --upstream-tag v1.1.0 -- "the upstream tag v1.1.0 is not merged into HEAD"
check "missing upstream tag, no --upstream-tag: blocked" 1 "$tmp/notags" -- "no stable upstream tag (vX.Y.Z) is merged into HEAD"
r=$(fresh c9); g "$r" tag v9.9.9 "$F1"
check "fork-only tag kept in the checkout: blocked (F1 falls out of the range)" 1 "$r" --upstream-tag v1.1.0 -- "commit $F1 is not a non-merge commit of the range"
git -C "$r" tag -l | xargs git -C "$r" tag -d > /dev/null 2>&1; g "$r" fetch -q --no-tags --prune "$base" '+refs/tags/_:refs/tags/_'
check "fork-only tag dropped and the upstream tags re-imported as the proof workflow does: valid" 0 "$r" --upstream-tag v1.1.0 -- '"status":"valid"' '"range_commits":2'

echo "checks: $checks, failed: $failed"
[ "$failed" -eq 0 ]

--- end .aidev02/proof/manifest-check.test.sh ---

Codegraph context
index_state: absent; checked_at: see artifacts/codegraph.md; worktree_root: /home/coder/workspaces/worktrees/IronOrca/issue-36; projectPath: /home/coder/workspaces/worktrees/IronOrca/issue-36
call codegraph only when index_state: fresh, never to widen scope
Q2b ran on the Grep/Read floor. Dependents not in the diff:
none

Delta diff from the previous reviewed tree (empty on the first review):
Earlier blocking findings of this start (empty on the first review):
Saved-probe re-check hit locations (may be empty):

Do not trust the implementer's report.

First mark each earlier blocking finding resolved, open or regressed from the diff. Then, for each AC, mark it met or unmet. Require citations: every AC you mark, met or unmet, carries a `path:line` or `Ti.ACk@path:line` citation, and an unmet mark lists the finding ids behind it. Do not return a verdict; the orchestrator computes it.

For every finding answer four questions, each yes or no:

1. ac-outcome-missing: is output an AC requires absent, or does it contradict the AC text, or does an evidence claim you could not verify have no evidence row?
2. false-claim: is a claim in delivered text or code false against live source, or does a recipe or instruction followed as written not do what the text says?
3. harmful-effect: does code or a recipe this task added or changed write, append, chmod or delete tracked or production data, mutate state outside the task's declared outputs, or expose a secret?
4. quoted-constraint-breach: does the diff violate a quoted plan constraint, out-of-scope, non-goal or non-negotiable item, or an explicit task instruction?

Anchor rule: cite exactly one anchor per yes. ac-outcome-missing: the quoted AC words. false-claim: the live-source path:line holding the contradicting text. harmful-effect: the diff line that is the write. quoted-constraint-breach: the quoted constraint or instruction text. A yes without a valid anchor does not block.

Write one line per finding:
F<k>.<j> ac=<Ti.ACk|scope> at=<path:line> anchor=<quoted text or path:line> chk=<amiss,false,harm,constraint as y/n> family=<id> fix=<text> [covers=<quoted AC clause or constraint>]: <text>
Do not write sev=, trigger=, first= or origin=; the orchestrator adds them. Write one status line per earlier blocking finding: F<m>.<j> resolved|open|regressed.

Inside /sc:implement this protocol's severity model governs this review and takes precedence over the session's output style and the copy of it injected into every subagent; only blocking findings may fail an attempt.

You are not given an adviser answer, brief, evidence file or troubleshoot report. Do not read the retry folders (legacy `.dev/implement/<slug>/retries/`, managed `<pkg>/artifacts/retries/`) or `.dev/troubleshoot/`. A citation into either makes the verdict `cannot-verify`.
The prior-findings slot above carries earlier blocking finding lines that the orchestrator copies byte for byte from `review-*.md` and `repair-*.md`; they reach you as prompt text, not as an evidence file. Do not read those folders to get them, and never cite the slot or the file it came from.
