---
schema: workflow-plan/1.2
source: ./source.md
strategy: systematic
depth: standard
slug: TASK-WF-remediationSourc-20261217-221805
version: '1'
priority: Medium
created_date: '2026-12-17'
---

# Delete upstream's redundant delegatedPhoneServerOffers stub so merged Orca releases stay under the 300-line limit

Source: ./source.md
Goal: Every merge of upstream Orca v1.4.296, v1.4.297, v1.4.298 and v1.4.299 into aidev02 leaves src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts at 295 counted lines (the oxlint max-lines limit is 300), with mobile pairing and WebSocket dispatch behaviour unchanged.

## Constraints

- Scope is two files: src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts and .aidev02/ownership.json. The pairing hook (the channelProven constant and the browserMobilePairing call before the setClientId block), runtime-rpc-mobile-pairing-dispatch.ts, runtime-rpc-device-dispatch.ts, runtime-rpc-mobile-pairing.ts, .oxlintrc.json, .github/workflows/orca-port-proof.yml and the .aidev02/proof scripts stay untouched. Scope is judged by `git diff --name-only origin/aidev02 -- . ':!.dev'` after the fetch (M-02); the merge itself brings the .aidev02/proof scripts in without this change editing them.
- The coordinator approved this design (option D alone). The three-line hook (option A, 300 of 300, zero spare lines) is the documented fallback and is not built here.
- The change deletes upstream-owned lines. The pull request body and the result file say so plainly, and say that a future upstream edit of that stub gives a modify/delete merge conflict to resolve through the port issue pipeline. Those texts, the pull request, the review loop and the follow-up commit that adds the fix commit's SHA to supporting.commits belong to the pull-request step that follows this plan, not to its tasks.
- End-state check for the spec's manifest acceptance (M-01, source.md:22), run by the pull-request step: the follow-up commit that adds the code commit's full SHA to supporting.commits touches only .aidev02/ownership.json and is made with an explicit pathspec. At the branch tip, `bash .aidev02/proof/manifest-check.sh --candidate . --upstream-tag v1.4.295` prints no `::error::` line, exits 0 and shows status valid, and `jq -e '.supporting.commits | index("<code SHA>")' .aidev02/ownership.json` succeeds; the output is saved to ./artifacts/pr-manifest-check-final.log. Any later commit outside .aidev02/ gets its SHA added in an .aidev02/-only commit and the check is rerun; the assigned code commit is never amended or rebased, and the pull request is merged as a merge commit, not a squash.
- Run tests and anything launched with ORCA_BACKGROUND_LAUNCH=1; never show or focus a window.
- Evidence files go under ./artifacts/ in this package. The read-only scratch clone of upstream at /tmp/porter-crash.w8Jsa9JO/ironorca is only read from (git show, git rev-parse), never written to; scratch work goes into a private directory made with mktemp -d under /tmp.

## Phase 1: Remove the redundant stub

## Task 1: Delete the stub and its two unused imports in runtime-rpc-websocket-dispatch.ts, and prove the result

In src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts delete lines 315 to 321: the blank line before the comment, the comment `// Pairing lives above this class in the server chain; RuntimeRpcMobilePairing provides it.` and the method `protected delegatedPhoneServerOffers(_device: DeviceEntry): RpcContext['delegatedPhoneServerOffers']` that returns `undefined`, so the class body ends with the closing brace of handleWebSocketMessage followed by the closing brace of the class. Then delete line 10, `import type { DeviceEntry } from './pairing/device-entry'`, and change line 9 from `import type { RpcContext, RpcRequest } from '../core'` to `import type { RpcRequest } from '../core'`, because RpcContext and DeviceEntry are used in this file only by the deleted stub.

Why this is safe, for a reviewer who sees only this task: the only call of the method is `this.delegatedPhoneServerOffers(device)` at line 127 of src/main/runtime/rpc/server/runtime-rpc-device-dispatch.ts, whose base class defines the same stub returning `undefined` at line 67; the class RuntimeRpcMobilePairing in src/main/runtime/rpc/server/runtime-rpc-mobile-pairing.ts overrides it at line 35 and is the most-derived class, so the same method runs before and after the deletion. The hook before the setClientId block (lines 284 to 292 of the file) must not move or change, because setClientId clears the socket's pre-auth timer and marks it authenticated.

Acceptance criteria:

- The diff of src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts shows only the removed blank line, comment and stub, the removed DeviceEntry import and the rewritten RpcContext import; the hook lines and the setClientId block are unchanged, and no other file is edited by this task.
- `pnpm tc:node` passes (the override at runtime-rpc-mobile-pairing.ts line 35 is typed RpcContext while the base stub at runtime-rpc-device-dispatch.ts line 67 is typed RpcDispatchStreamingOptions; this run is the check that the deletion keeps the types sound); its output is saved to ./artifacts/t1-tc-node.log.
- `pnpm exec oxlint src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` prints no error and `pnpm exec oxfmt --check src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` reports the file correctly formatted; both outputs are saved to ./artifacts/t1-lint-format.log.
- The counted line count of the changed file on aidev02 is 292: run oxlint on it with a scratch copy of .oxlintrc.json (made in a private mktemp directory) whose TypeScript max-lines override has max lowered to 1, so oxlint prints `File has too many lines (292)`; the repo's own unchanged .oxlintrc.json on the same file prints no max-lines error; the output is saved to ./artifacts/t1-count-aidev02.log.
- Merged with v1.4.296 (commit 04199b8e70d): a three-way merge made with `git merge-file -p` of ours = the changed file, base = `git show v1.4.295:src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts`, theirs = `git -C /tmp/porter-crash.w8Jsa9JO/ironorca show v1.4.296:src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` has no conflict, prints no max-lines error under the repo's .oxlintrc.json and prints `File has too many lines (295)` under the lowered-limit scratch config; saved to ./artifacts/t1-tag-v1.4.296.log.
- Merged with v1.4.297 (commit c9476f7dd51): the same merge and the same two oxlint runs give no conflict, no max-lines error and a count of 295; saved to ./artifacts/t1-tag-v1.4.297.log.
- Merged with v1.4.298 (commit 9b7ca5a7747): the same merge and the same two oxlint runs give no conflict, no max-lines error and a count of 295; saved to ./artifacts/t1-tag-v1.4.298.log.
- Merged with v1.4.299 (commit b6a24704a9b): the same merge and the same two oxlint runs give no conflict, no max-lines error and a count of 295; saved to ./artifacts/t1-tag-v1.4.299.log.
- `ORCA_BACKGROUND_LAUNCH=1 pnpm test src/main/runtime/rpc/server --maxWorkers=2` passes, including src/main/runtime/rpc/server/runtime-rpc-browser-mobile-pairing.test.ts and src/main/runtime/rpc/server/runtime-rpc-browser-mobile-pairing-delegated.test.ts; the output is saved to ./artifacts/t1-tests.log.
- No new test file is added (AGENTS.md: a test is the exception, and the max-lines rule and the proof-lint job already enforce this file's size).

## Phase 2: Account for the change in the ownership manifest

## Task 2: Record the stub deletion in the supporting reason of .aidev02/ownership.json

Depends on: Task 1

In .aidev02/ownership.json the `supporting.reason` string is one long list of clauses separated by semicolons, ending with the clause about the Agent sleep marker test (commit 06bb617b). Append one clause in the same style, saying that the fork deletes upstream's redundant `delegatedPhoneServerOffers` stub and its two imports from src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts so that the merged file stays at 295 of 300 counted lines for upstream v1.4.296 to v1.4.299 (IronOrca issue 32). The manifest has per-file entries only and no field for changed lines; the dispatch file is already listed under mobile-pairing in `files` and in `rows`, so no entry is added. Do not add a commit SHA in this task: a commit cannot contain its own SHA, so the pull-request step adds the code commit's full SHA to `supporting.commits` in a follow-up commit. Pull request 30 has merged (2026-12-17T21:55:34Z, merge commit b9f6677817307866247df26b6631ba14e01a8cc4) (M-01). Before the first manifest-check run and before editing ownership.json, run `git fetch origin aidev02` (the local origin/aidev02 is stale) and `git merge origin/aidev02` keeping every entry, because pull request 30 and this task both change the one-line supporting.reason. Prove it with `git merge-base --is-ancestor b9f6677817307866247df26b6631ba14e01a8cc4 HEAD` and `jq -e '.supporting.commits | index("bc94cf17b882b71556e2426ad63e398e769ec8f8")' .aidev02/ownership.json`; save both outputs to ./artifacts/t2-manifest-check.log.

Acceptance criteria:

- `jq empty .aidev02/ownership.json` succeeds, `supporting.reason` keeps every clause present after the merge of origin/aidev02 (pull request 30's included) word for word and gains exactly one new clause, and no other key of the file changes (in particular `supporting.commits`, `files` and `rows` are unchanged by this task). This is measured against the manifest after that merge, not the pre-merge HEAD (M-02): `diff <(git show HEAD:.aidev02/ownership.json | jq -S 'del(.supporting.reason)') <(jq -S 'del(.supporting.reason)' .aidev02/ownership.json)` prints nothing, and the output is saved to ./artifacts/t2-manifest-check.log.
- `bash .aidev02/proof/manifest-check.sh --candidate . --upstream-tag v1.4.295` is run after the merge and before the edit, and again after the edit (M-01). Each run prints no `::error::` line, exits 0 (log the exit code) and its JSON line shows `"status":"valid"`. An error naming bc94cf17b88 means the merge did not happen: redo it. Any other error is not this task's to fix: stop and report it. Both outputs are saved to ./artifacts/t2-manifest-check.log. The manifest check reads the committed history, so the code commit made by the pull-request step is not yet assigned at this point; the end-state check in Constraints settles that after the follow-up commit.
- `pnpm check:changed` is run once now that both tasks are done and passes, without `--no-verify`; its output is saved to ./artifacts/t2-check-changed.log.
- Only .aidev02/ownership.json is edited by this task, and `.dev/issues/` is never staged. Judged by `git diff --name-only origin/aidev02 -- . ':!.dev'` after the fetch (M-02), the list is only src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts and .aidev02/ownership.json; it is saved to ./artifacts/t2-manifest-check.log.
