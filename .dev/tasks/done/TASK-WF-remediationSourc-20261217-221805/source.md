# Remediation: Troubleshoot Report (IronOrca issue 32, port proof lint over 300 lines)

Goal: Apply the fix described in /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/troubleshoot/build-merging-upstream-orca-v1-4-296-or-20261217204702/REPORT.md

## Summary

On aidev02 the file src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts counts 298 lines against the oxlint max-lines limit of 300 (blank lines and comments are not counted). Upstream v1.4.296 adds 3 counted lines and the file is identical in v1.4.296 through v1.4.299, so each merge counts 301 and the hosted proof-lint job fails; this was reproduced locally with the repo's own oxlint on a clean three-way merge of all four tags. The coordinator (session orca updates, Clay's approval path) chose the fix: delete upstream's redundant delegatedPhoneServerOffers stub and the two imports it leaves unused, which gives 295 of 300 on each merge (5 spare lines) and changes no pairing code. Taking the pairing hook out of the file is not behaviour-safe, because the hook returns before setClientId, which clears the pre-auth timer and marks the socket authenticated (ws-transport.ts lines 135 to 142). The fix is a deletion of upstream-owned lines: the PR body and the result file must say so plainly, and must say that a future upstream edit of that stub gives a modify/delete conflict to resolve through the port issue pipeline. Option A (a three-line hook, 300 of 300, zero spare, helper renamed to pairing so the call fits printWidth 100) is the documented fallback and is not built.

## Files

- src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts: delete lines 315 to 321 (the blank line, the comment "Pairing lives above this class in the server chain; RuntimeRpcMobilePairing provides it." and the delegatedPhoneServerOffers stub); delete the import of DeviceEntry at line 10; change line 9 from `import type { RpcContext, RpcRequest } from '../core'` to `import type { RpcRequest } from '../core'`
- .aidev02/ownership.json: add the fix commit's full SHA to supporting.commits and extend supporting.reason with one clause saying the commit deletes upstream's redundant delegatedPhoneServerOffers stub from runtime-rpc-websocket-dispatch.ts (the manifest has per-file entries only and no field for changed lines; the file is already listed under mobile-pairing in files and rows). This is a second commit, because a commit cannot contain its own SHA.
- Not changed: runtime-rpc-mobile-pairing-dispatch.ts, runtime-rpc-device-dispatch.ts, runtime-rpc-mobile-pairing.ts, .oxlintrc.json, .github/workflows/orca-port-proof.yml and the .aidev02/proof scripts.

## Acceptance

- The change to runtime-rpc-websocket-dispatch.ts is only the deletion at lines 315 to 321 and the two import edits; the pairing hook at lines 284 to 287 and the setClientId block are untouched.
- Typecheck passes: `pnpm tc:node` (the override at runtime-rpc-mobile-pairing.ts line 35 returns RpcContext, the base stub at runtime-rpc-device-dispatch.ts line 67 returns RpcDispatchStreamingOptions; this is the check that the deletion keeps the types sound).
- Lint passes with the repo config on the changed file: `pnpm exec oxlint src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts`, and `pnpm exec oxfmt --check` on the same file is clean.
- The runtime RPC server tests pass on aidev02 with the change: `ORCA_BACKGROUND_LAUNCH=1 pnpm test src/main/runtime/rpc/server --maxWorkers=2`, including runtime-rpc-browser-mobile-pairing.test.ts and runtime-rpc-browser-mobile-pairing-delegated.test.ts.
- Each merge lands at 295 of 300 counted lines: for each of v1.4.296 (04199b8e70d), v1.4.297 (c9476f7dd51), v1.4.298 (9b7ca5a7747) and v1.4.299 (b6a24704a9b), merge the tag into a scratch branch or three-way merge the tag's copy of the file (read-only scratch clone /tmp/porter-crash.w8Jsa9JO/ironorca, never written to), run oxlint with the repo's .oxlintrc.json on the result, and record the counted line count (295) and that no max-lines error is printed. The aidev02 file itself counts 292 and passes.
- The ownership manifest check passes: `.aidev02/proof/manifest-check.sh` is run the way the proof workflow runs it (read .github/workflows/orca-port-proof.yml for the invocation) and prints no block; the fix commit is assigned once under supporting.commits.
- If open IronOrca pull request 30 merged first (it adds supporting commit bc94cf17 to .aidev02/ownership.json), merge origin/aidev02 into the branch and keep both entries.
- No new unit test is added (AGENTS.md: tests are the exception; the lint rule and the proof already enforce this file's size).
- `pnpm check:changed` is run once at the end and passes; hooks are never bypassed.
- Every command and its result (counts per tag, typecheck, lint, format, tests, manifest check) is written to the package's artifacts folder under .dev/tasks so the pull request body can quote it.
- The change is limited to the files listed under Files, and `.dev/issues/` is never staged.

## References

- REPORT.md: /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/troubleshoot/build-merging-upstream-orca-v1-4-296-or-20261217204702/REPORT.md
- Audit log: /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/troubleshoot/build-merging-upstream-orca-v1-4-296-or-20261217204702/audit.log
- Hypothesis card (chosen): /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/troubleshoot/build-merging-upstream-orca-v1-4-296-or-20261217204702/tier1-hypothesis.md
- Observation with captured oxlint output: /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/troubleshoot/build-merging-upstream-orca-v1-4-296-or-20261217204702/tier1-observation.md
- Impact (partial, one production caller): /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/troubleshoot/build-merging-upstream-orca-v1-4-296-or-20261217204702/impact/impact.md
- Owner brief: /home/coder/workspaces/IronFlow/.dev/research/release-planning-20261127/briefs/BRIEF-IO32-fix.md
- Issue: https://github.com/IronbellyOrg/IronOrca/issues/32

## Pipeline Hardening

pipeline_hardening_verdict: not_applicable
waiver_status: none
(Downstream stages must not re-green a blocked/advisory closure — spec §5.4 L411.)

## Revision 1

- Replaces package: TASK-WF-remediationSourc-20261217-210752 (archived under .dev/tasks/archive/TASK-WF-remediationSourc-20261217-210752/)
- Review report: .dev/reflect/pre-remediationSourc-20261217211003/REPORT.md
- Fix map: ./artifacts/revision-log.md (diff: ./artifacts/plan.diff)
