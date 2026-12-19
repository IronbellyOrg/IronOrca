d6be9ee6c025672359e4b64f8a44e8360e14747d
Review one task for spec compliance.

Task brief: ## Task 3: Keep only upstream tags in the candidate checkout of the proof workflow

Depends on: Task 1
Covers: REQ-36005, REQ-36006

Edit `.github/workflows/orca-port-proof.yml` only, in the step "Import the upstream tags into the candidate checkout" (lines 133 to 142). Add `--prune` to the existing fetch at line 141 so it reads `git fetch --no-tags --prune "$GITHUB_WORKSPACE/pristine" '+refs/tags/*:refs/tags/*'`, which leaves the candidate with exactly the tags of the pristine upstream checkout and so no fork-only release-looking tag can shrink the range. Update the comment at lines 138 and 139 to say the tags of this repository are dropped and only the upstream tags remain. If `--prune` does not leave exactly the pristine tags in the throwaway check below, use instead the one line `git tag -l | xargs -r git tag -d` placed before the fetch at line 141 (both forms were run once in a throwaway pair of repos and left only the pristine tags). Leave the verify at line 142 and the baseline lookup at line 215 as they are, and do not touch the `proof-guard` blocks.
Acceptance criteria:
T3.AC1: Line 141 holds the new fetch (or the delete line plus the unchanged fetch), the comment at lines 138 and 139 matches, and `git diff` of the file shows changes only in that step.
T3.AC2: A throwaway pair of repositories under `/tmp` (a pristine repository with tags v1.0.0 and v1.1.0, and a candidate clone of it holding the extra fork-only tags v9.9.9 and fork-note), run with `bash -euo pipefail` over the exact step commands, ends with exit code 0, holds exactly the tags v1.0.0 and v1.1.0, and `git rev-parse --verify "refs/tags/v1.1.0^{commit}"` (the check of line 142) succeeds. A second run on a candidate clone made with `--no-tags` also ends with exit code 0. The commands and results are saved to `./artifacts/t3-tag-step.log`.
T3.AC3: The baseline lookup at line 215 (`git tag --merged "$old"`) is read again and still gets a stable upstream tag from a candidate that holds only upstream tags; the log says so in one line.
Global constraints: - Scope is exactly four files: `.aidev02/proof/manifest-check.sh`, `.github/workflows/orca-port-proof.yml`, `.aidev02/ownership.json` and the new `.aidev02/proof/manifest-check.test.sh`. No new checker flag, no new manifest field, no other refactor, no change to `.aidev02/proof/ownership.validate.jq`.

- The checker and its test use `bash`, `git` and `jq` only. The checker runs no code of the checkout it checks.
- Scratch work happens under `/tmp` in a folder this run creates. The folder `/tmp/porter-crash.w8Jsa9JO/ironorca` is a read-only source of the upstream tags v1.4.295 to v1.4.299: copy its git data into the scratch folder, never write to it. Its copy is a partial clone, so build merges in a full copy of its git data, not in a fresh clone of it.
- Textual merge conflicts of a scratch merge may be resolved to the fork side, because the checker reads only the commit history, `ownership.json` and the scripts of `package.json`.
- Evidence files that tasks write go under `./artifacts/` in this package and are committed. Do not stage `.dev/issues/` or `.dev/troubleshoot/`. Do not commit, push, open a pull request or merge in this plan; the commit and pull request steps follow it.
- Any commit that touches `.dev/` later needs its own `supporting.commits` entry in `.aidev02/ownership.json`, added by a following manifest-only commit, and the manifest stays oxfmt-clean. This is a note for the commit step, not a task.
  Start sha: d6be9ee6c025672359e4b64f8a44e8360e14747d
  Diff against the start snapshot: diff --git a/.github/workflows/orca-port-proof.yml b/.github/workflows/orca-port-proof.yml
  index 75b5df233f3..43bf5517911 100644
  --- a/.github/workflows/orca-port-proof.yml
  +++ b/.github/workflows/orca-port-proof.yml
  @@ -135,10 +135,10 @@ jobs:
  PRISTINE_TAG: ${{ needs.resolve.outputs.pristine_tag }}
  run: |
  set -euo pipefail
-          # The manifest check reads the highest stable upstream tag merged into the candidate, so the candidate
-          # checkout needs full history and the upstream tags, whatever tags this repository holds.

*          # The manifest check subtracts every stable upstream tag merged into the candidate, so the candidate
*          # checkout needs full history and only the upstream tags: --prune drops the tags of this repository.
           echo pristine >> .git/info/exclude

-          git fetch --no-tags "$GITHUB_WORKSPACE/pristine" '+refs/tags/*:refs/tags/*'

*          git fetch --no-tags --prune "$GITHUB_WORKSPACE/pristine" '+refs/tags/*:refs/tags/*'
           git rev-parse --verify "refs/tags/$PRISTINE_TAG^{commit}"
       - name: Install dependencies
         id: install

--- new untracked file .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t3-tag-step.log (full contents) ---

# T3 tag-step proof, 2026-12-19T02:55:49Z; git 2.47.3; script /tmp/io36/t3sim.sh (text at the end of this file)

## step commands extracted from /home/coder/workspaces/worktrees/IronOrca/issue-36/.github/workflows/orca-port-proof.yml

set -euo pipefail

# The manifest check subtracts every stable upstream tag merged into the candidate, so the candidate

# checkout needs full history and only the upstream tags: --prune drops the tags of this repository.

echo pristine >> .git/info/exclude
git fetch --no-tags --prune "$GITHUB_WORKSPACE/pristine" '+refs/tags/_:refs/tags/_'
git rev-parse --verify "refs/tags/$PRISTINE_TAG^{commit}"

== case with-fork-tags: candidate tags before: fork-note v1.0.0 v1.1.0 v9.9.9
baseline lookup of line 215 before the step (old tip = HEAD): v9.9.9
step exit code: 0
| From /tmp/io36/t3sim.hc3WwD/W-with-fork-tags/pristine
| - [deleted] (none) -> fork-note
| - [deleted] (none) -> v9.9.9
| 9f3a3f0e973dd81b591a783e66a962c70541f327
candidate tags after: v1.0.0 v1.1.0
baseline lookup of line 215 after the step: v1.1.0
verify of line 142: ok
== case no-tags: candidate tags before: fork-note v9.9.9
baseline lookup of line 215 before the step (old tip = HEAD): v9.9.9
step exit code: 0
| From /tmp/io36/t3sim.hc3WwD/W-no-tags/pristine
| - [deleted] (none) -> fork-note
| - [deleted] (none) -> v9.9.9
| * [new tag] v1.0.0 -> v1.0.0
| * [new tag] v1.1.0 -> v1.1.0
| 9f3a3f0e973dd81b591a783e66a962c70541f327
candidate tags after: v1.0.0 v1.1.0
baseline lookup of line 215 after the step: v1.1.0
verify of line 142: ok
exit code of the script: 0

--- /tmp/io36/t3sim.sh ---
#!/usr/bin/env bash

# T3 proof: run the exact commands of the workflow step "Import the upstream tags into the candidate checkout"

# in a throwaway repo pair, and the baseline lookup of orca-port-proof.yml:215 before and after.

set -u
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
WF=/home/coder/workspaces/worktrees/IronOrca/issue-36/.github/workflows/orca-port-proof.yml
T=$(mktemp -d /tmp/io36/t3sim.XXXXXX); trap 'rm -rf "$T"' EXIT

# the run block of the step, exactly as in the workflow file (10 spaces of indentation removed)

STEP=$(awk '/- name: Import the upstream tags into the candidate checkout/{f=1} f&&/run: \|/{r=1;next} r&&/^ - name:/{exit} r{sub(/^ /,"");print}' "$WF")
echo "## step commands extracted from $WF"; echo "$STEP"; echo
git init -q "$T/P" && cd "$T/P" && git commit -q --allow-empty -m u1 && git tag v1.0.0 && git commit -q --allow-empty -m u2 && git tag v1.1.0
base215() { git tag --merged "${1:-HEAD}" --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -n 1; }
run_case() { # label, clone flags
local label=$1; shift
W="$T/W-$label"; git clone -q "$@" "$T/P" "$W" && cd "$W" && git commit -q --allow-empty -m fork-commit
git tag v9.9.9; git tag fork-note # fork-only tags, v9.9.9 stable-looking and merged into HEAD
git clone -q "$T/P" "$W/pristine" # the pristine upstream checkout, inside the candidate as in the workflow
echo "== case $label: candidate tags before: $(git tag -l | tr '\n' ' ')"
echo " baseline lookup of line 215 before the step (old tip = HEAD): $(base215 HEAD)"
export GITHUB_WORKSPACE="$W" PRISTINE_TAG=v1.1.0
bash -euo pipefail -c "$STEP" > "$T/step.out" 2>&1; rc=$?
echo " step exit code: $rc"; sed 's/^/ | /' "$T/step.out"
echo " candidate tags after: $(git tag -l | tr '\n' ' ')"
echo " baseline lookup of line 215 after the step: $(base215 HEAD)"
echo " verify of line 142: $(git rev-parse --verify "refs/tags/v1.1.0^{commit}" >/dev/null 2>&1 && echo ok || echo FAILED)"
}
run_case with-fork-tags
run_case no-tags --no-tags
--- end ---

--- end .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t3-tag-step.log ---

--- new untracked file .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t3-format-check.txt (full contents) ---
command: node_modules/.bin/oxfmt --check .github/workflows/orca-port-proof.yml
Checking formatting...

All matched files use the correct format.
Finished in 7ms on 1 files using 28 threads.
exit code: 0

--- end .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t3-format-check.txt ---

Codegraph context
index_state: absent; checked_at: see artifacts/codegraph.md; worktree_root: /home/coder/workspaces/worktrees/IronOrca/issue-36; projectPath: /home/coder/workspaces/worktrees/IronOrca/issue-36
call codegraph only when index_state: fresh, never to widen scope
Q2b ran on the Grep/Read floor. Dependents not in the diff:

- .github/workflows/orca-port-proof.yml:142 (rev-parse --verify of the pristine tag, same step) and :211, :215 (hunk_coverage: needs refs/tags/$PRISTINE_TAG and takes the newest stable tag merged into the old tip): both still work after the step, shown in artifacts/t3-tag-step.log (verify ok, baseline lookup v1.1.0)
- .github/workflows/orca-port-proof.yml:161 (manifest-check.sh call): runs after this step in the same job; sees only upstream tags
- other tag readers (:91-96 ls-remote on upstream, :128/:312/:379/:545/:717 checkout refs) read upstream data or run in other jobs with their own checkouts; no reader of fork-only tags found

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
