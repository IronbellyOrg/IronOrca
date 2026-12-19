e6bb5891050ea75c05ae04fa5d6ec245db89f6c1
Review one task for spec compliance.

Task brief: ## Task 2: Remove the three out-of-range supporting entries and prove baseline and weekly merges pass

Depends on: Task 1
Covers: REQ-36002, REQ-36003, REQ-36006

Edit `.aidev02/ownership.json` only. Remove the three commit ids 1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3, 4d5547e23f5eccdeb9e88e1b96c90728d07285e2 and 9507207032ccbb62c1a1c56ce57eb51ed1b6bae2 from `supporting.commits` (lines 2967 to 2969) and cut their sentence from the `supporting.reason` text (line 2986): the sentence that begins "upstream release-snapshot commits of v1.4.245 (1c6ac8c3, 4d5547e2 and 95072070)" and ends "although they are upstream code and no fork change", with its separator, so the text around it stays a valid sentence list. Do not add 4eaacae0 or 953f15ea to the manifest. This is a removal and is listed on its own line in the pull request body (what and why).
Acceptance criteria:
T2.AC1: `jq -e . .aidev02/ownership.json` passes, `supporting.commits` no longer holds the three ids, `supporting.reason` no longer holds the v1.4.245 sentence and still ends cleanly, and neither 4eaacae0 nor 953f15ea appears anywhere in the file. `pnpm exec oxfmt --check .aidev02/ownership.json` passes (run `pnpm install` in this worktree first only if the node tools are missing; the failed node-pty build in the Setup tab is not part of this fix).
T2.AC2: With the changed checker and the changed manifest copied into a scratch full copy checked out at fork head 30279d36, `--upstream-tag v1.4.295` ends in status valid with range_commits 72, assigned_commits 38 and excluded_commits 34 (baseline). Output saved to `./artifacts/t2-baseline-v1.4.295.txt`.
T2.AC3: The same changed checker and manifest in a scratch merge of 30279d36 with v1.4.296 ends in status valid with range_commits 72, assigned_commits 38 and excluded_commits 34 with no manual manifest commit. The same is checked for v1.4.297, v1.4.298 and v1.4.299 (each merged on its own into a fresh copy of 30279d36, conflicts resolved to the fork side): each result is valid, or the file says which merge failed to build and why. Outputs and the exact commands saved to `./artifacts/t2-weekly-merges.txt`.
Global constraints: - Scope is exactly four files: `.aidev02/proof/manifest-check.sh`, `.github/workflows/orca-port-proof.yml`, `.aidev02/ownership.json` and the new `.aidev02/proof/manifest-check.test.sh`. No new checker flag, no new manifest field, no other refactor, no change to `.aidev02/proof/ownership.validate.jq`.

- The checker and its test use `bash`, `git` and `jq` only. The checker runs no code of the checkout it checks.
- Scratch work happens under `/tmp` in a folder this run creates. The folder `/tmp/porter-crash.w8Jsa9JO/ironorca` is a read-only source of the upstream tags v1.4.295 to v1.4.299: copy its git data into the scratch folder, never write to it. Its copy is a partial clone, so build merges in a full copy of its git data, not in a fresh clone of it.
- Textual merge conflicts of a scratch merge may be resolved to the fork side, because the checker reads only the commit history, `ownership.json` and the scripts of `package.json`.
- Evidence files that tasks write go under `./artifacts/` in this package and are committed. Do not stage `.dev/issues/` or `.dev/troubleshoot/`. Do not commit, push, open a pull request or merge in this plan; the commit and pull request steps follow it.
- Any commit that touches `.dev/` later needs its own `supporting.commits` entry in `.aidev02/ownership.json`, added by a following manifest-only commit, and the manifest stays oxfmt-clean. This is a note for the commit step, not a task.
  Start sha: e6bb5891050ea75c05ae04fa5d6ec245db89f6c1
  Diff against the start snapshot: diff --git a/.aidev02/ownership.json b/.aidev02/ownership.json
  index cf893567a43..4fce2ca45db 100644
  --- a/.aidev02/ownership.json
  +++ b/.aidev02/ownership.json
  @@ -2964,9 +2964,6 @@
  "8f73393f5c25e459211fbce84f494434e7a8c782",
  "d803a768cd9958d6ea059e35c541fce3c42cf7bf",
  "d9ffa683b352a9e17888fc50baa01bbab6f95d4b",
-      "1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3",
-      "4d5547e23f5eccdeb9e88e1b96c90728d07285e2",
-      "9507207032ccbb62c1a1c56ce57eb51ed1b6bae2",
       "508462f32057bf7720bb4e355da852e7574b6735",
       "1087002b262f60174f7d51d1537866d81094be68",
       "22c7c4c94ddcaaf4d8cd55eb8b2660859d509e51",

@@ -2983,6 +2980,6 @@
"ee15f804e103fcdbf10504c31ac26248399aaa40",
"2fecdc43d0caf19db9993a78aa6d8cbb4a366c02"
],

- "reason": "Typecheck repairs for the casts of the added tests and for the floating note root fallback: they change test files and one fallback that other behaviors own, and no behavior of its own; fork infrastructure (commits 8f73393f, 32b43e22, d803a768 and d9ffa683): IronOrca issue 2 fork-boundary guard and secret scan, and IronOrca issue 21 fork guard upstream update mode, no application code; upstream release-snapshot commits of v1.4.245 (1c6ac8c3, 4d5547e2 and 95072070): v1.4.245 is not an ancestor of v1.4.295, so these three upstream commits stay in the range of the manifest check although they are upstream code and no fork change; the one-line import repair of the fork guard test config/scripts/ironorca-upstream-proof.test.mjs after upstream moved its module (commit 508462f3, approved by the coordinator orca-updates, 10 Dec 9:45 PM Central); hosted-run fix-ups of the fork tests found by the proof run (commit 1087002b: a mock type in the revoke-label test); the one-line seed of the empty disabled-agent list in upstream tab-bar-create-menu-lazy.test.tsx (commit a093504a): our default disables aug, and a changed disabled list makes the store drop the agent detection that the test seeds in the same write, so the menu opened without agent rows (decision of the coordinator, 11 Dec 2026, option 2), and the removal of the throwaway diagnostic test that found it (commit 844fc05c); the lint ratchet baselines of the fork files found by the hosted proof run (focus-read rows 6 and 15, one whole-workspace-walk row, nine path-literal lines for the nested-worker-depth paths named in the proof workflow, signed off by the coordinator orca-updates, 11 Dec 2026) (commit 652f63fc); the split of eight upstream files that the fork had pushed over the 300-line limit, with the two catalog keys that nothing references any more (commit 0a53df54), and the SAFETY comments on three fork test assertions (commit 1e84b054); the Agent sleep marker test that now runs the loader chain instead of one function (commit 06bb617b); the formatter fix of the fork register .github/ironorca/register.yml, two reason lines re-quoted the way the pinned oxfmt 0.79.0 wants, no behavior (commit bc94cf17, IronOrca pull request 25, 12 Dec 2026); the root-folder anchor .dev/README.md, one documentation file so that later fork pull requests can carry their work records under .dev/ (commit 5b527cee, IronOrca issue 32); the fork deletes upstream's redundant delegatedPhoneServerOffers stub and its two imports from src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts so that the merged file stays at 295 of 300 counted lines for upstream v1.4.296 to v1.4.299 (IronOrca issue 32); the formatter pass over the issue 32 work records under .dev/tasks/, whitespace only, no behavior (commit 2fecdc43, IronOrca issue 32)"

* "reason": "Typecheck repairs for the casts of the added tests and for the floating note root fallback: they change test files and one fallback that other behaviors own, and no behavior of its own; fork infrastructure (commits 8f73393f, 32b43e22, d803a768 and d9ffa683): IronOrca issue 2 fork-boundary guard and secret scan, and IronOrca issue 21 fork guard upstream update mode, no application code; the one-line import repair of the fork guard test config/scripts/ironorca-upstream-proof.test.mjs after upstream moved its module (commit 508462f3, approved by the coordinator orca-updates, 10 Dec 9:45 PM Central); hosted-run fix-ups of the fork tests found by the proof run (commit 1087002b: a mock type in the revoke-label test); the one-line seed of the empty disabled-agent list in upstream tab-bar-create-menu-lazy.test.tsx (commit a093504a): our default disables aug, and a changed disabled list makes the store drop the agent detection that the test seeds in the same write, so the menu opened without agent rows (decision of the coordinator, 11 Dec 2026, option 2), and the removal of the throwaway diagnostic test that found it (commit 844fc05c); the lint ratchet baselines of the fork files found by the hosted proof run (focus-read rows 6 and 15, one whole-workspace-walk row, nine path-literal lines for the nested-worker-depth paths named in the proof workflow, signed off by the coordinator orca-updates, 11 Dec 2026) (commit 652f63fc); the split of eight upstream files that the fork had pushed over the 300-line limit, with the two catalog keys that nothing references any more (commit 0a53df54), and the SAFETY comments on three fork test assertions (commit 1e84b054); the Agent sleep marker test that now runs the loader chain instead of one function (commit 06bb617b); the formatter fix of the fork register .github/ironorca/register.yml, two reason lines re-quoted the way the pinned oxfmt 0.79.0 wants, no behavior (commit bc94cf17, IronOrca pull request 25, 12 Dec 2026); the root-folder anchor .dev/README.md, one documentation file so that later fork pull requests can carry their work records under .dev/ (commit 5b527cee, IronOrca issue 32); the fork deletes upstream's redundant delegatedPhoneServerOffers stub and its two imports from src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts so that the merged file stays at 295 of 300 counted lines for upstream v1.4.296 to v1.4.299 (IronOrca issue 32); the formatter pass over the issue 32 work records under .dev/tasks/, whitespace only, no behavior (commit 2fecdc43, IronOrca issue 32)"
  }
  }

--- new untracked file .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-baseline-v1.4.295.txt (full contents) ---

# T2 baseline proof, 2026-12-19T02:52:24Z. Scratch: /tmp/io36/full (git data copy of the read-only source), worktree /tmp/io36/wt2

== baseline 30279d36 (fork head, upstream tag v1.4.295): checkout 30279d360062660a414f4d8e1382b90b0ed5933e with the changed .aidev02/ownership.json copied in
command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candidate /tmp/io36/wt2 --upstream-tag v1.4.295
{"assigned_commits":38,"errors":[],"excluded_commits":34,"head":"30279d360062660a414f4d8e1382b90b0ed5933e","range_commits":72,"schema":"orca-sync.manifest-check.v1","status":"valid","upstream_tag":"v1.4.295"}
exit code: 0

## Construction commands (as run): the baseline is the scratch worktree of the same scratch repo checked out detached at 30279d360062660a414f4d8e1382b90b0ed5933e with the changed ownership.json copied in; the script is /tmp/io36/t2proof.sh (text in t2-weekly-merges.txt)

--- end .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-baseline-v1.4.295.txt ---

--- new untracked file .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt (full contents) ---

# T2 weekly-merge proof, 2026-12-19T02:52:26Z. Each branch = fork head 30279d36 merged with the tag on its own (textual conflicts resolved to the fork side; the checker reads only history, ownership.json and package.json)

== merge of v1.4.296: checkout f424d400254008649d9a29ae1179997f5111a298 with the changed .aidev02/ownership.json copied in
command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candidate /tmp/io36/wt2 --upstream-tag v1.4.296
{"assigned_commits":38,"errors":[],"excluded_commits":34,"head":"f424d400254008649d9a29ae1179997f5111a298","range_commits":72,"schema":"orca-sync.manifest-check.v1","status":"valid","upstream_tag":"v1.4.296"}
exit code: 0

== merge of v1.4.297: checkout 0f18db8fdc2818f678ccded1c0fde8280aef4a1f with the changed .aidev02/ownership.json copied in
command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candidate /tmp/io36/wt2 --upstream-tag v1.4.297
{"assigned_commits":38,"errors":[],"excluded_commits":34,"head":"0f18db8fdc2818f678ccded1c0fde8280aef4a1f","range_commits":72,"schema":"orca-sync.manifest-check.v1","status":"valid","upstream_tag":"v1.4.297"}
exit code: 0

== merge of v1.4.298: checkout 88dfca786ddab0311ca94bc70c19fa9e81600b9b with the changed .aidev02/ownership.json copied in
command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candidate /tmp/io36/wt2 --upstream-tag v1.4.298
{"assigned_commits":38,"errors":[],"excluded_commits":34,"head":"88dfca786ddab0311ca94bc70c19fa9e81600b9b","range_commits":72,"schema":"orca-sync.manifest-check.v1","status":"valid","upstream_tag":"v1.4.298"}
exit code: 0

== merge of v1.4.299: checkout 509fbef5544e29f933f27349435623691d3214fa with the changed .aidev02/ownership.json copied in
command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candidate /tmp/io36/wt2 --upstream-tag v1.4.299
{"assigned_commits":38,"errors":[],"excluded_commits":34,"head":"509fbef5544e29f933f27349435623691d3214fa","range_commits":72,"schema":"orca-sync.manifest-check.v1","status":"valid","upstream_tag":"v1.4.299"}
exit code: 0

## Construction commands (as run; added to answer review finding F1.1 of T2)

# 1. scratch git data: a copy of the read-only source, never written to

mkdir -p /tmp/io36/full && cp -a /tmp/porter-crash.w8Jsa9JO/ironorca/.git /tmp/io36/full/.git
cd /tmp/io36/full && git config core.bare false

# 2. one scratch merge per tag, each from a clean checkout of fork head 30279d36 (script text below; observed output: v1.4.296 'conflicts resolved to ours / cand v1.4.296 head=f424d40025', v1.4.297 head=0f18db8fdc, v1.4.298 head=88dfca786d, v1.4.299 head=509fbef554, each with 'conflicts resolved to ours')

for t in v1.4.296 v1.4.297 v1.4.298 v1.4.299; do bash /tmp/io36/mkcand.sh $t; done
--- /tmp/io36/mkcand.sh ---
#!/usr/bin/env bash

# usage: mkcand.sh <tag> : scratch merge of 30279d36 with <tag>; conflicts resolved to ours (checker reads history, manifest, package.json only)

set -u
t=$1; cd /tmp/io36/full
git merge --abort 2>/dev/null
git checkout -q -f --detach 30279d360062660a414f4d8e1382b90b0ed5933e && git branch -f "io36-cand-$t" HEAD && git checkout -q "io36-cand-$t" || exit 2
if ! git -c user.name=t -c user.email=t@t merge --no-edit -q "$t" >/dev/null 2>&1; then
for f in $(git diff --name-only --diff-filter=U); do git checkout --ours -- "$f" && git add -- "$f"; done
git -c user.name=t -c user.email=t@t commit -q --no-edit || exit 3
echo "conflicts resolved to ours"
fi
echo "cand $t head=$(git rev-parse --short HEAD)"
--- end ---

# 3. the proof run above: /tmp/io36/t2proof.sh (a throwaway worktree /tmp/io36/wt2 of the scratch repo; each run checks out the merge head detached, copies the changed .aidev02/ownership.json in, runs the checker)

--- /tmp/io36/t2proof.sh ---
#!/usr/bin/env bash

# T2 proof: changed checker + changed manifest on the baseline and on scratch merges. Output to the two artifact files.

set -u
W=/home/coder/workspaces/worktrees/IronOrca/issue-36; PKG=$W/.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402
CHK=$W/.aidev02/proof/manifest-check.sh; MAN=/tmp/io36/own-final.json; WT=/tmp/io36/wt2
cd /tmp/io36/full && git worktree prune
[ -d $WT ] || git worktree add -q --detach $WT HEAD
run() { # label ref tag
cd $WT && git checkout -q -f --detach "$2" && cp $MAN $WT/.aidev02/ownership.json
echo "== $1: checkout $(git rev-parse HEAD) with the changed .aidev02/ownership.json copied in"
echo "command: bash $CHK --candidate $WT --upstream-tag $3"
bash $CHK --candidate $WT --upstream-tag $3 | tail -1; echo "exit code: ${PIPESTATUS[0]}"; echo
}
{ echo "# T2 baseline proof, $(date -u +%Y-%m-%dT%H:%M:%SZ). Scratch: /tmp/io36/full (git data copy of the read-only source), worktree $WT"
run "baseline 30279d36 (fork head, upstream tag v1.4.295)" 30279d360062660a414f4d8e1382b90b0ed5933e v1.4.295; } > $PKG/artifacts/t2-baseline-v1.4.295.txt 2>&1
{ echo "# T2 weekly-merge proof, $(date -u +%Y-%m-%dT%H:%M:%SZ). Each branch = fork head 30279d36 merged with the tag on its own (textual conflicts resolved to the fork side; the checker reads only history, ownership.json and package.json)"
for t in v1.4.296 v1.4.297 v1.4.298 v1.4.299; do run "merge of $t" io36-cand-$t $t; done; } > $PKG/artifacts/t2-weekly-merges.txt 2>&1
cat $PKG/artifacts/t2-baseline-v1.4.295.txt $PKG/artifacts/t2-weekly-merges.txt | grep -E '^(==|\{|exit code|# T2)' | cut -c1-330
--- end ---

--- end .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt ---

--- new untracked file .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-manifest-checks.txt (full contents) ---

# T2 manifest checks, 2026-12-19T02:53:51Z

command: jq -e . .aidev02/ownership.json > /dev/null
exit code: 0
command: node_modules/.bin/oxfmt --check .aidev02/ownership.json
Checking formatting...

All matched files use the correct format.
Finished in 9ms on 1 files using 28 threads.
exit code: 0
command: grep -c -E '1c6ac8c3|4d5547e2|95072070|4eaacae0|953f15ea|v1\.4\.245' .aidev02/ownership.json
0

--- end .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-manifest-checks.txt ---

Codegraph context
index_state: absent; checked_at: see artifacts/codegraph.md; worktree_root: /home/coder/workspaces/worktrees/IronOrca/issue-36; projectPath: /home/coder/workspaces/worktrees/IronOrca/issue-36
call codegraph only when index_state: fresh, never to widen scope
Q2b ran on the Grep/Read floor. Dependents not in the diff:

- .aidev02/proof/manifest-check.sh:134 reads supporting.commits (Grep over .github, .aidev02/proof, config, package.json found no other reader of supporting.commits or of the removed ids; the workflow lines 159, 329, 566, 742 read other manifest keys)
- .aidev02/proof/ownership.validate.jq:74-83 checks the shape of supporting only (40-hex list, non-empty reason, no duplicates): unchanged and still satisfied (see the baseline run in artifacts)

Delta diff from the previous reviewed tree (empty on the first review):
Earlier blocking findings of this start (empty on the first review): F1.1 sev=blocking trigger=B1 ac=T2.AC3 at=.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:1 anchor="Outputs and the exact commands saved to `./artifacts/t2-weekly-merges.txt`" chk=y,n,n,n family=weekly-merge-evidence fix=add the exact git commands that built each scratch merge first=A1 origin=new: the file keeps only the checker command lines; the commands that created each merge head are not saved

Saved-probe re-check hit locations (may be empty): .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:3;.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:8;.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:13;.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:18;.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-baseline-v1.4.295.txt:3;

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
