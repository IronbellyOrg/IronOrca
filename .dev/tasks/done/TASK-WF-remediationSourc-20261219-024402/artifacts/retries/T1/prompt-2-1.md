c6e8f24f00abd60f437a7a4619a016020eb1bf51
Review one task for spec compliance.

Task brief: ## Task 1: Subtract every merged stable upstream tag in manifest-check.sh

Covers: REQ-36001

Change `.aidev02/proof/manifest-check.sh` only. At line 109, inside the branch that starts at line 108, replace the single-tag range with the range of all merged stable tags: build the array `merged` with `mapfile -t merged < <(git -C "$candidate" tag --merged HEAD | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$')`, then build `range` with `git -C "$candidate" rev-list --no-merges HEAD "${merged[@]/#/^refs/tags/}"` piped to `LC_ALL=C sort`, keeping `range_n=${#range[@]}` on the next line. The `refs/tags/` prefix stops a branch named like a tag from being picked. Keep `--upstream-tag` required and printed as `upstream_tag`, and keep it checked as merged into HEAD: the lines 57 and 99 to 107 stay as they are. Reword the header comment at lines 11 to 18 so it says the range is the non-merge commits of HEAD that are not reachable from any stable upstream tag merged into HEAD, that `--upstream-tag` names the tag being ported and must be merged into HEAD, and that the caller must keep fork-only tags out of the checkout (the proof workflow does). Reword the tail of the message at line 131 so it no longer names `$tag..HEAD`; keep its start `commit $c is not a non-merge commit of the range` so the wording that the new test greps stays stable. The only in-repo caller is `.github/workflows/orca-port-proof.yml` at line 161 with `--upstream-tag "$PRISTINE_TAG"`; it must keep working unchanged.
Acceptance criteria:
T1.AC1: Lines 109 and 110 of `.aidev02/proof/manifest-check.sh` build `merged` and `range` as described, `bash -n .aidev02/proof/manifest-check.sh` passes, and `git diff` of the file shows changes only in the header comment (lines 11 to 18), the range lines and the message at line 131.
T1.AC2: In a scratch full copy of the git data under `/tmp`, checked out at fork head 30279d36 and merged with v1.4.296 (conflicts resolved to the fork side), running this file with `--candidate <that folder> --upstream-tag v1.4.296` while `ownership.json` is still unchanged ends in status blocked with exactly three errors, each "is not a non-merge commit of the range", for 1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3, 4d5547e23f5eccdeb9e88e1b96c90728d07285e2 and 9507207032ccbb62c1a1c56ce57eb51ed1b6bae2, and no "never assigned" error for 4eaacae04356849f4e104fa013bbd31551631ed6 or 953f15ea18f19b582d3cc10f40147a0583d51daf. The command and its output are saved to `./artifacts/t1-unchanged-manifest.txt`.
T1.AC3: No message of the file still names the range as `$tag..HEAD` (a Grep for `\.\.HEAD` in the file finds only code, not a message).
Global constraints: - Scope is exactly four files: `.aidev02/proof/manifest-check.sh`, `.github/workflows/orca-port-proof.yml`, `.aidev02/ownership.json` and the new `.aidev02/proof/manifest-check.test.sh`. No new checker flag, no new manifest field, no other refactor, no change to `.aidev02/proof/ownership.validate.jq`.

- The checker and its test use `bash`, `git` and `jq` only. The checker runs no code of the checkout it checks.
- Scratch work happens under `/tmp` in a folder this run creates. The folder `/tmp/porter-crash.w8Jsa9JO/ironorca` is a read-only source of the upstream tags v1.4.295 to v1.4.299: copy its git data into the scratch folder, never write to it. Its copy is a partial clone, so build merges in a full copy of its git data, not in a fresh clone of it.
- Textual merge conflicts of a scratch merge may be resolved to the fork side, because the checker reads only the commit history, `ownership.json` and the scripts of `package.json`.
- Evidence files that tasks write go under `./artifacts/` in this package and are committed. Do not stage `.dev/issues/` or `.dev/troubleshoot/`. Do not commit, push, open a pull request or merge in this plan; the commit and pull request steps follow it.
- Any commit that touches `.dev/` later needs its own `supporting.commits` entry in `.aidev02/ownership.json`, added by a following manifest-only commit, and the manifest stays oxfmt-clean. This is a note for the commit step, not a task.
  Start sha: c6e8f24f00abd60f437a7a4619a016020eb1bf51
  Diff against the start snapshot: diff --git a/.aidev02/proof/manifest-check.sh b/.aidev02/proof/manifest-check.sh
  index fa3cfa190a0..02a6fd3428a 100755
  --- a/.aidev02/proof/manifest-check.sh
  +++ b/.aidev02/proof/manifest-check.sh
  @@ -9,13 +9,14 @@

# or beside it); every non-merge commit of the range appears exactly once in a behavior's commits, in

# supporting.commits or in not_carried (a fork commit the port deliberately does not carry, with its reason;

# git history keeps it, so it still has to be accounted for), where the range is the non-merge commits of

-# HEAD that are not reachable from the
-# highest stable upstream tag (vX.Y.Z) merged into HEAD, and a commit whose changes all lie under
+# HEAD that are not reachable from any
+# stable upstream tag (vX.Y.Z) merged into HEAD, and a commit whose changes all lie under

# .aidev02/ or in .github/workflows/orca-port-proof.yml is a manifest-infrastructure commit that needs no

# assignment; every assigned commit is a commit of the range; every commands entry names a script of

# package.json; every break.patch exists under <manifest-dir>/mutations/.

-# With --upstream-tag the baseline is exactly that tag (it must be merged into HEAD), so a stable-looking tag that
-# only the candidate repository holds can never become the baseline; the proof workflow passes the tag it ports.
+# --upstream-tag names the upstream tag being ported (it must be merged into HEAD and is reported as upstream_tag).
+# Every stable tag merged into HEAD leaves the range, so the checkout must hold only upstream tags: a stable-looking
+# tag that only the candidate repository holds would shrink the range, so the caller must drop such tags first.

# The checkout needs its full history and its upstream tags: a shallow checkout, or one without a stable

# upstream tag merged into HEAD, is blocked.

# Output: one ::error:: line per reason (sorted), then one line of JSON with sorted keys

@@ -106,7 +107,8 @@ else
elif [ -z "$tag" ]; then
block "no stable upstream tag (vX.Y.Z) is merged into HEAD: manifest-check.sh needs the full history and the upstream tags"
else

- mapfile -t range < <(git -C "$candidate" rev-list --no-merges "$tag..HEAD" | LC_ALL=C sort)

* mapfile -t merged < <(git -C "$candidate" tag --merged HEAD | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$')
* mapfile -t range < <(git -C "$candidate" rev-list --no-merges HEAD "${merged[@]/#/^refs/tags/}" | LC_ALL=C sort)
  range_n=${#range[@]}
  declare -A in_range=() is_infra=()
  for c in "${range[@]}"; do
  @@ -128,7 +130,7 @@ else
  while IFS= read -r c; do
  [ -n "$c" ] || continue
  assigned[$c]=1

-      [ -n "${in_range[$c]:-}" ] || block "commit $c is not a non-merge commit of the range $tag..HEAD"

*      [ -n "${in_range[$c]:-}" ] || block "commit $c is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)"
  done < <(jq -r '[(.behaviors | arrays | .[] | objects | .commits | arrays | .[] | strings), (.supporting | objects | .commits | arrays | .[] | strings), (.not_carried | arrays | .[] | objects | .commit | strings)] | .[]' "$manifest")
  assigned_n=${#assigned[@]}
  for c in "${range[@]}"; do

--- new untracked file .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t1-unchanged-manifest.txt (full contents) ---

# T1 proof, unchanged manifest. Scratch: /tmp/io36/full (git data copy of the read-only source), branch io36-cand-v1.4.296 = 30279d36 merged with v1.4.296 (2 textual conflicts resolved to the fork side)

# command: bash .aidev02/proof/manifest-check.sh --candidate /tmp/io36/full --upstream-tag v1.4.296

::error::commit 1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3 is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)
::error::commit 4d5547e23f5eccdeb9e88e1b96c90728d07285e2 is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)
::error::commit 9507207032ccbb62c1a1c56ce57eb51ed1b6bae2 is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)
{"assigned_commits":41,"errors":["commit 1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3 is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)","commit 4d5547e23f5eccdeb9e88e1b96c90728d07285e2 is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)","commit 9507207032ccbb62c1a1c56ce57eb51ed1b6bae2 is not a non-merge commit of the range (HEAD minus every stable upstream tag merged into it)"],"excluded_commits":34,"head":"f424d400254008649d9a29ae1179997f5111a298","range_commits":72,"schema":"orca-sync.manifest-check.v1","status":"blocked","upstream_tag":"v1.4.296"}
exit code: 1

--- end .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t1-unchanged-manifest.txt ---

Codegraph context
index_state: absent; checked_at: see artifacts/codegraph.md; worktree_root: /home/coder/workspaces/worktrees/IronOrca/issue-36; projectPath: /home/coder/workspaces/worktrees/IronOrca/issue-36
call codegraph only when index_state: fresh, never to widen scope
Q2b ran on the Grep/Read floor. Dependents not in the diff:

- .github/workflows/orca-port-proof.yml:161 (only caller; passes --upstream-tag "$PRISTINE_TAG"; unchanged by T1; still works: the flag is parsed at manifest-check.sh:52-57 and the baseline checks at :99-107 are untouched)

Delta diff from the previous reviewed tree (empty on the first review): diff --git a/.aidev02/proof/manifest-check.sh b/.aidev02/proof/manifest-check.sh
index 6955f3a6894..02a6fd3428a 100755
--- a/.aidev02/proof/manifest-check.sh
+++ b/.aidev02/proof/manifest-check.sh
@@ -16,7 +16,7 @@

# package.json; every break.patch exists under <manifest-dir>/mutations/.

# --upstream-tag names the upstream tag being ported (it must be merged into HEAD and is reported as upstream_tag).

# Every stable tag merged into HEAD leaves the range, so the checkout must hold only upstream tags: a stable-looking

-# tag that only the candidate repository holds would shrink the range, and the proof workflow drops such tags.
+# tag that only the candidate repository holds would shrink the range, so the caller must drop such tags first.

# The checkout needs its full history and its upstream tags: a shallow checkout, or one without a stable

# upstream tag merged into HEAD, is blocked.

# Output: one ::error:: line per reason (sorted), then one line of JSON with sorted keys

Earlier blocking findings of this start (empty on the first review): F1.1 sev=blocking trigger=B2 ac=scope at=.github/workflows/orca-port-proof.yml:122 anchor=".github/workflows/orca-port-proof.yml:122 `fetch-tags: true`; :138-141 `git fetch --no-tags ... '+refs/tags/*:refs/tags/*'`; no step deletes a tag" chk=n,y,n,n family=header-claim-workflow-drops-tags fix=reword the header to say only that the caller must keep fork-only tags out of the checkout, with no claim about what the workflow does now first=A1 origin=new: the header says "the proof workflow drops such tags"; at this tree the workflow keeps the fork tags (fetch-tags: true at :122) and only adds upstream tags (:141)

Saved-probe re-check hit locations (may be empty): 14:# .aidev02/ or in .github/workflows/orca-port-proof.yml is a manifest-infrastructure commit that needs no;122: .aidev02/* | .github/workflows/orca-port-proof.yml) ;;;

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
