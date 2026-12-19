---
schema: workflow-plan/1.2
source: ./source.md
strategy: systematic
depth: standard
slug: TASK-WF-remediationSourc-20261219-024402
version: '1'
priority: Medium
created_date: '2026-12-19'
---

# Stop the ownership check from counting commits of an older upstream release as fork commits (IronOrca issue 36)

Source: ./source.md
Goal: After a weekly sync merges a newer upstream release, `.aidev02/proof/manifest-check.sh` no longer asks for ownership of the side commits of an older merged release (4eaacae0 and 953f15ea for v1.4.295), while every real fork commit is still checked exactly once and fork-only tags cannot hide fork commits, so the proof passes without a manual manifest-only commit.

## Constraints

- Scope is exactly four files: `.aidev02/proof/manifest-check.sh`, `.github/workflows/orca-port-proof.yml`, `.aidev02/ownership.json` and the new `.aidev02/proof/manifest-check.test.sh`. No new checker flag, no new manifest field, no other refactor, no change to `.aidev02/proof/ownership.validate.jq`.
- The checker and its test use `bash`, `git` and `jq` only. The checker runs no code of the checkout it checks.
- Scratch work happens under `/tmp` in a folder this run creates. The folder `/tmp/porter-crash.w8Jsa9JO/ironorca` is a read-only source of the upstream tags v1.4.295 to v1.4.299: copy its git data into the scratch folder, never write to it. Its copy is a partial clone, so build merges in a full copy of its git data, not in a fresh clone of it.
- Textual merge conflicts of a scratch merge may be resolved to the fork side, because the checker reads only the commit history, `ownership.json` and the scripts of `package.json`.
- Evidence files that tasks write go under `./artifacts/` in this package and are committed. Do not stage `.dev/issues/` or `.dev/troubleshoot/`. Do not commit, push, open a pull request or merge in this plan; the commit and pull request steps follow it.
- Any commit that touches `.dev/` later needs its own `supporting.commits` entry in `.aidev02/ownership.json`, added by a following manifest-only commit, and the manifest stays oxfmt-clean. This is a note for the commit step, not a task.

## Phase 1: Range of fork commits

## Task 1: Subtract every merged stable upstream tag in manifest-check.sh

Covers: REQ-36001

Change `.aidev02/proof/manifest-check.sh` only. At line 109, inside the branch that starts at line 108, replace the single-tag range with the range of all merged stable tags: build the array `merged` with `mapfile -t merged < <(git -C "$candidate" tag --merged HEAD | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$')`, then build `range` with `git -C "$candidate" rev-list --no-merges HEAD "${merged[@]/#/^refs/tags/}"` piped to `LC_ALL=C sort`, keeping `range_n=${#range[@]}` on the next line. The `refs/tags/` prefix stops a branch named like a tag from being picked. Keep `--upstream-tag` required and printed as `upstream_tag`, and keep it checked as merged into HEAD: the lines 57 and 99 to 107 stay as they are. Reword the header comment at lines 11 to 18 so it says the range is the non-merge commits of HEAD that are not reachable from any stable upstream tag merged into HEAD, that `--upstream-tag` names the tag being ported and must be merged into HEAD, and that the caller must keep fork-only tags out of the checkout (the proof workflow does). Reword the tail of the message at line 131 so it no longer names `$tag..HEAD`; keep its start `commit $c is not a non-merge commit of the range` so the wording that the new test greps stays stable. The only in-repo caller is `.github/workflows/orca-port-proof.yml` at line 161 with `--upstream-tag "$PRISTINE_TAG"`; it must keep working unchanged.

Acceptance criteria:

- Lines 109 and 110 of `.aidev02/proof/manifest-check.sh` build `merged` and `range` as described, `bash -n .aidev02/proof/manifest-check.sh` passes, and `git diff` of the file shows changes only in the header comment (lines 11 to 18), the range lines and the message at line 131.
- In a scratch full copy of the git data under `/tmp`, checked out at fork head 30279d36 and merged with v1.4.296 (conflicts resolved to the fork side), running this file with `--candidate <that folder> --upstream-tag v1.4.296` while `ownership.json` is still unchanged ends in status blocked with exactly three errors, each "is not a non-merge commit of the range", for 1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3, 4d5547e23f5eccdeb9e88e1b96c90728d07285e2 and 9507207032ccbb62c1a1c56ce57eb51ed1b6bae2, and no "never assigned" error for 4eaacae04356849f4e104fa013bbd31551631ed6 or 953f15ea18f19b582d3cc10f40147a0583d51daf. The command and its output are saved to `./artifacts/t1-unchanged-manifest.txt`.
- No message of the file still names the range as `$tag..HEAD` (a Grep for `\.\.HEAD` in the file finds only code, not a message).

## Phase 2: Manifest and release proof

## Task 2: Remove the three out-of-range supporting entries and prove baseline and weekly merges pass

Depends on: Task 1
Covers: REQ-36002, REQ-36003, REQ-36006

Edit `.aidev02/ownership.json` only. Remove the three commit ids 1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3, 4d5547e23f5eccdeb9e88e1b96c90728d07285e2 and 9507207032ccbb62c1a1c56ce57eb51ed1b6bae2 from `supporting.commits` (lines 2967 to 2969) and cut their sentence from the `supporting.reason` text (line 2986): the sentence that begins "upstream release-snapshot commits of v1.4.245 (1c6ac8c3, 4d5547e2 and 95072070)" and ends "although they are upstream code and no fork change", with its separator, so the text around it stays a valid sentence list. Do not add 4eaacae0 or 953f15ea to the manifest. This is a removal and is listed on its own line in the pull request body (what and why).

Acceptance criteria:

- `jq -e . .aidev02/ownership.json` passes, `supporting.commits` no longer holds the three ids, `supporting.reason` no longer holds the v1.4.245 sentence and still ends cleanly, and neither 4eaacae0 nor 953f15ea appears anywhere in the file. `pnpm exec oxfmt --check .aidev02/ownership.json` passes (run `pnpm install` in this worktree first only if the node tools are missing; the failed node-pty build in the Setup tab is not part of this fix).
- With the changed checker and the changed manifest copied into a scratch full copy checked out at fork head 30279d36, `--upstream-tag v1.4.295` ends in status valid with range_commits 72, assigned_commits 38 and excluded_commits 34 (baseline). Output saved to `./artifacts/t2-baseline-v1.4.295.txt`.
- The same changed checker and manifest in a scratch merge of 30279d36 with v1.4.296 ends in status valid with range_commits 72, assigned_commits 38 and excluded_commits 34 with no manual manifest commit. The same is checked for v1.4.297, v1.4.298 and v1.4.299 (each merged on its own into a fresh copy of 30279d36, conflicts resolved to the fork side): each result is valid, or the file says which merge failed to build and why. Outputs and the exact commands saved to `./artifacts/t2-weekly-merges.txt`.

## Phase 3: Upstream-only tags in the proof workflow

## Task 3: Keep only upstream tags in the candidate checkout of the proof workflow

Depends on: Task 1
Covers: REQ-36005, REQ-36006

Edit `.github/workflows/orca-port-proof.yml` only, in the step "Import the upstream tags into the candidate checkout" (lines 133 to 142). Add `--prune` to the existing fetch at line 141 so it reads `git fetch --no-tags --prune "$GITHUB_WORKSPACE/pristine" '+refs/tags/*:refs/tags/*'`, which leaves the candidate with exactly the tags of the pristine upstream checkout and so no fork-only release-looking tag can shrink the range. Update the comment at lines 138 and 139 to say the tags of this repository are dropped and only the upstream tags remain. If `--prune` does not leave exactly the pristine tags in the throwaway check below, use instead the one line `git tag -l | xargs -r git tag -d` placed before the fetch at line 141 (both forms were run once in a throwaway pair of repos and left only the pristine tags). Leave the verify at line 142 and the baseline lookup at line 215 as they are, and do not touch the `proof-guard` blocks.

Acceptance criteria:

- Line 141 holds the new fetch (or the delete line plus the unchanged fetch), the comment at lines 138 and 139 matches, and `git diff` of the file shows changes only in that step.
- A throwaway pair of repositories under `/tmp` (a pristine repository with tags v1.0.0 and v1.1.0, and a candidate clone of it holding the extra fork-only tags v9.9.9 and fork-note), run with `bash -euo pipefail` over the exact step commands, ends with exit code 0, holds exactly the tags v1.0.0 and v1.1.0, and `git rev-parse --verify "refs/tags/v1.1.0^{commit}"` (the check of line 142) succeeds. A second run on a candidate clone made with `--no-tags` also ends with exit code 0. The commands and results are saved to `./artifacts/t3-tag-step.log`.
- The baseline lookup at line 215 (`git tag --merged "$old"`) is read again and still gets a stable upstream tag from a candidate that holds only upstream tags; the log says so in one line.

## Phase 4: History test

## Task 4: Add the history test .aidev02/proof/manifest-check.test.sh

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

- `bash .aidev02/proof/manifest-check.test.sh` ends with exit code 0 and prints one pass line per case above; the output is saved to `./artifacts/t4-new-checker.log`.
- Old checker proof. Make a scratch folder under `/tmp` and save in it, side by side, two files made with `git show` from `origin/aidev02`: `.aidev02/proof/manifest-check.sh` and `.aidev02/proof/ownership.validate.jq` (the checker looks for its validator only in `config/` or beside itself, so a lone copy stops every case with "ownership.validate.jq is missing next to manifest-check.sh"). `MANIFEST_CHECK=<scratch folder>/manifest-check.sh bash .aidev02/proof/manifest-check.test.sh` ends with a non-zero exit code. `./artifacts/t4-old-checker.log` holds the output of that run (written with a redirect, not through a pipe) and the exit code as its last line, and shows the case old-release side commit as failed with the checker's own output: the line `::error::commit <id of S> is never assigned to a behavior, to supporting or to not_carried` and the JSON field range_commits with the value 3. No line of the log contains `ownership.validate.jq is missing`. The scratch folder is removed after the log is saved. This shows the test fails on the current checker because of S, and passes on the fixed one.
- The test leaves no folder behind in `/tmp` and no file in the worktree (`git status --short` shows only the new test file besides the other tasks' changes), and `shellcheck` is not required but `bash -n .aidev02/proof/manifest-check.test.sh` passes.
- The new file holds only paths under `.aidev02/`, so the checker treats a commit that adds it as a manifest-infrastructure commit that needs no assignment; `pnpm check:changed` runs once at the end and passes (or its failures are listed as unrelated to these four files).
