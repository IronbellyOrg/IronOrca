---
schema: workflow-plan/1.2
source: ./source.md
strategy: systematic
depth: standard
slug: TASK-WF-designSpec-20261230-181110
version: '1'
priority: Medium
created_date: '2026-12-30'
---

# Run the ownership manifest check on every pull request to aidev02

Source: ./source.md
Goal: A pull request to `aidev02`, draft or ready, goes red when a commit in the checked range is not assigned in `.aidev02/ownership.json`.

## Constraints

- Change only `.github/workflows/ironorca-guards.yml`. Do not edit `.github/workflows/orca-port-proof.yml`, `.aidev02/proof/manifest-check.sh` or any guard rule, and do not weaken an existing check.
- No branch protection or ruleset change, no workflow deactivated, no upgrade work, nothing touching pull request 63 or issue 64.
- No new test file. No secrets in the workflow.
- The later commit that assigns this work's own hash in `.aidev02/ownership.json`, and the pull request, are delivery steps outside this plan. That commit also assigns any `.dev/tasks/` commit, and no commit touching anything outside `.aidev02/` or `.github/workflows/orca-port-proof.yml` follows it (M4).
- Delivery gate (M1): the issue's requirement stays open until the pull request's first head fails `ownership-manifest` naming the workflow commit and the later manifest commit turns it green.

## Phase 1: Enforce ownership on pull requests

## Task 1: Add the ownership-manifest job to the fork guard workflow

In `.github/workflows/ironorca-guards.yml`, add `edited` to the `pull_request` `types` list, and add a second job `ownership-manifest` beside `fork-boundary`, following `./source.md` section "Change": condition `github.event_name == 'push' || github.base_ref == 'aidev02'` with no draft skip; `ubuntu-24.04`; `timeout-minutes: 10`; `actions/checkout@v6` with `fetch-depth: 0`, `sparse-checkout: .aidev02`, `persist-credentials: false`; one step that fetches upstream tags with `git fetch --no-tags --prune https://github.com/stablyai/orca.git '+refs/tags/*:refs/tags/*'` and then runs `bash .aidev02/proof/manifest-check.sh --candidate .`. Comments stay short and say why (tags, drafts, and that a new commit is assigned by a later commit touching only `.aidev02/`). The existing `fork-boundary` job stays as it is.

The workflow is read by `config/scripts/ironorca-workflow-wiring.test.mjs` (finds the guard step by name across all jobs), checked by `checkForkWorkflowRules` in `.github/ironorca/guard/check-fork-boundary.mjs`, and listed under `fork_files` in `.github/ironorca/register.yml`. No other workflow changes, so there is no canonical Coder copy to update: Coder holds a copy of `orca-port-proof.yml` only (`./source.md` section "Decisions").

Covers: REQ-52001, REQ-52002

Acceptance criteria:

- Every pull request whose base is `aidev02`, draft included, runs the job; pull requests to other branches skip it; a push to `aidev02` runs it.
- The step's commands, run unchanged in a throwaway clone under `/tmp` of the fork at `aidev02`, cloned with `--filter=blob:none --sparse` then `git sparse-checkout set .aidev02` like the job's checkout (M2), exit 0; with one extra unassigned commit on top they exit 1 and name that commit's hash. Output of both runs is in `./artifacts/t1-ownership-check.txt` (M3).
- The fork boundary check still passes for a head holding this change (`fork-workflow-rules` included), and `config/scripts/ironorca-workflow-wiring.test.mjs` still passes.
- `.github/workflows/orca-port-proof.yml` is unchanged, so no canonical Coder workflow copy changes.
- Start state: none, reads no runtime id at start: .github/workflows/ironorca-guards.yml:41
