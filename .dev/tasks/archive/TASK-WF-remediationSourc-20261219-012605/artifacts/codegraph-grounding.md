# Codegraph grounding

## Run state

- index_state: absent (the codegraph server disconnected during this session; the lookup tools are not listed). Token: graph:unlisted
- checked_at: 2026-12-19T01:26:30Z
- worktree_root: /home/coder/workspaces/worktrees/IronOrca/issue-36
- access: none; every lookup below used Grep, Glob and Read (the permanent floor)

## Resolved symbols

The source names a bash script, a GitHub workflow, a JSON data file and one new test script; none holds a code symbol of the indexed languages that a task changes, except the shell functions of the checker.

- `.aidev02/proof/manifest-check.sh`: `finish()` (line 32), `block()` (:45), `stop()` (:46); the range is built at :109 inside the `else` branch that starts at :108; `$tag` comes from :98 and :102; the assignment check runs at :128-140. Read this session.
- `.github/workflows/orca-port-proof.yml`: step "Import the upstream tags into the candidate checkout" at :133-142 (fetch at :141, verify at :142); checker call at :161; `hunk_coverage()` at :209-219 (baseline lookup :215). Read this session.
- `.aidev02/ownership.json`: `supporting.commits` at lines 2959-2986 area (ids at :2967-2969), `supporting.reason` at :2986. Read by the validator this session.
- `.aidev02/proof/ownership.validate.jq`: shape rules the new test's manifest must satisfy. Read by an analyst this session.

## Dependents

- manifest-check.sh has exactly one in-repo caller, `.github/workflows/orca-port-proof.yml:161` (Grep for `manifest-check` over `.github/` and `.aidev02/` found only the workflow, the script itself and `ownership.validate.jq` mentions). The caller passes `--upstream-tag "$PRISTINE_TAG"`, so every task keeps that flag working.
- The tag import step feeds the checker (:161) and `hunk_coverage` (:211, :215); other jobs have their own checkouts.
- The Coder repository lists the sha256 of the proof scripts (workflow header :4-6); out of this repository.
- `.github/ironorca/guard/proof-workflow-rules.mjs` holds rules for the proof workflow; Grep found no tag, fetch or manifest-check rule in it.

## Pre-check

Grep, Glob and Read only (index_state absent). 4 tasks checked:

- Task 1: `.aidev02/proof/manifest-check.sh` exists; lines 57, 99-107, 109-110, 131 and the header at 11-18 were read this session and match the plan. Dependent: the single caller at `.github/workflows/orca-port-proof.yml:161` is named in the task.
- Task 2: `.aidev02/ownership.json` exists; the three ids (lines 2967-2969) and the reason sentence (line 2986) were verified by the evidence validator this session. No other task depends on it except the proof runs inside Task 2.
- Task 3: `.github/workflows/orca-port-proof.yml` exists; the step at lines 133-142 and the baseline lookup at line 215 match the plan. Dependents named: the verify at :142 and `hunk_coverage` (:209-219).
- Task 4: `.aidev02/proof/manifest-check.test.sh` does not exist yet (the task creates it); `.aidev02/proof/ownership.validate.jq` exists and is named as the shape source.
  Dependents of the touched symbols that no task names: none found (the Coder repository's sha256 list is outside this repository and is listed in the source as a follow-up).
