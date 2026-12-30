# Codegraph grounding

## Run state

- index_state: stale
- token: graph:stale (`codegraph_status` could not measure changes since the index; 7450 references pending)
- checked_at: 2026-12-30T17:55:49Z
- worktree_root / projectPath: the `orca-ownership-52` worktree root
- access: mcp (not used for lookups; Grep and Read floor)

## Resolved symbols

- `.github/workflows/ironorca-guards.yml`: job `fork-boundary`, step `Check the fork boundary`
- `.aidev02/proof/manifest-check.sh` (unchanged; `--candidate`)
- `checkForkWorkflowRules` in `.github/ironorca/guard/check-fork-boundary.mjs`

## Dependents

- `config/scripts/ironorca-workflow-wiring.test.mjs` reads the guard step by name from every job of the workflow
- `.github/ironorca/register.yml` lists the workflow under `fork_files`
- `.github/ironorca/guard/check-fork-boundary.mjs` applies the fork workflow rules to it

## Pre-check

- Task 1: named files exist; `checkForkWorkflowRules` resolves; the three dependents above are named in the task; 0 unlisted dependents found by Grep for `ironorca-guards`.
