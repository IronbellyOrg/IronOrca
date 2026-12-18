7071ca80328fbea483fc016b4e164b5d83418988
Review one task for spec compliance.

Task brief: Task 1 of the plan /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/tasks/to-do/TASK-WF-remediationSourc-20261217-221805/TASK-WF-remediationSourc-20261217-221805.md ("Delete the stub and its two unused imports in runtime-rpc-websocket-dispatch.ts, and prove the result"). The package root is /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/tasks/to-do/TASK-WF-remediationSourc-20261217-221805 and every `./artifacts/...` path below is relative to it; the checkout is /home/coder/workspaces/worktrees/IronOrca/issue-32. Read the plan file for the full text of Task 1 and its acceptance criteria; they are:
Task text: In src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts delete lines 315 to 321: the blank line before the comment, the comment `// Pairing lives above this class in the server chain; RuntimeRpcMobilePairing provides it.` and the method `protected delegatedPhoneServerOffers(_device: DeviceEntry): RpcContext['delegatedPhoneServerOffers']` that returns `undefined`, so the class body ends with the closing brace of handleWebSocketMessage followed by the closing brace of the class. Then delete line 10, `import type { DeviceEntry } from './pairing/device-entry'`, and change line 9 from `import type { RpcContext, RpcRequest } from '../core'` to `import type { RpcRequest } from '../core'`, because RpcContext and DeviceEntry are used in this file only by the deleted stub. The hook before the setClientId block (lines 284 to 292 of the file) must not move or change.
T1.AC1: The diff of src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts shows only the removed blank line, comment and stub, the removed DeviceEntry import and the rewritten RpcContext import; the hook lines and the setClientId block are unchanged, and no other file is edited by this task.
T1.AC2: `pnpm tc:node` passes (the override at runtime-rpc-mobile-pairing.ts line 35 is typed RpcContext while the base stub at runtime-rpc-device-dispatch.ts line 67 is typed RpcDispatchStreamingOptions; this run is the check that the deletion keeps the types sound); its output is saved to ./artifacts/t1-tc-node.log.
T1.AC3: `pnpm exec oxlint src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` prints no error and `pnpm exec oxfmt --check src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` reports the file correctly formatted; both outputs are saved to ./artifacts/t1-lint-format.log.
T1.AC4: The counted line count of the changed file on aidev02 is 292: run oxlint on it with a scratch copy of .oxlintrc.json (made in a private mktemp directory) whose TypeScript max-lines override has max lowered to 1, so oxlint prints `File has too many lines (292)`; the repo's own unchanged .oxlintrc.json on the same file prints no max-lines error; the output is saved to ./artifacts/t1-count-aidev02.log.
T1.AC5: Merged with v1.4.296 (commit 04199b8e70d): a three-way merge made with `git merge-file -p` of ours = the changed file, base = `git show v1.4.295:src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts`, theirs = `git -C /tmp/porter-crash.w8Jsa9JO/ironorca show v1.4.296:src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` has no conflict, prints no max-lines error under the repo's .oxlintrc.json and prints `File has too many lines (295)` under the lowered-limit scratch config; saved to ./artifacts/t1-tag-v1.4.296.log.
T1.AC6: Merged with v1.4.297 (commit c9476f7dd51): the same merge and the same two oxlint runs give no conflict, no max-lines error and a count of 295; saved to ./artifacts/t1-tag-v1.4.297.log.
T1.AC7: Merged with v1.4.298 (commit 9b7ca5a7747): the same merge and the same two oxlint runs give no conflict, no max-lines error and a count of 295; saved to ./artifacts/t1-tag-v1.4.298.log.
T1.AC8: Merged with v1.4.299 (commit b6a24704a9b): the same merge and the same two oxlint runs give no conflict, no max-lines error and a count of 295; saved to ./artifacts/t1-tag-v1.4.299.log.
T1.AC9: `ORCA_BACKGROUND_LAUNCH=1 pnpm test src/main/runtime/rpc/server --maxWorkers=2` passes, including src/main/runtime/rpc/server/runtime-rpc-browser-mobile-pairing.test.ts and src/main/runtime/rpc/server/runtime-rpc-browser-mobile-pairing-delegated.test.ts; the output is saved to ./artifacts/t1-tests.log.
T1.AC10: No new test file is added (AGENTS.md: a test is the exception, and the max-lines rule and the proof-lint job already enforce this file's size).
Global constraints: Scope is two files: src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts and .aidev02/ownership.json. The pairing hook (the channelProven constant and the browserMobilePairing call before the setClientId block), runtime-rpc-mobile-pairing-dispatch.ts, runtime-rpc-device-dispatch.ts, runtime-rpc-mobile-pairing.ts, .oxlintrc.json, .github/workflows/orca-port-proof.yml and the .aidev02/proof scripts stay untouched. Scope is judged by `git diff --name-only origin/aidev02 -- . ':!.dev'` after the fetch (M-02). The change deletes upstream-owned lines; the pull request body and result file say so (not a task of this plan). Run tests and anything launched with ORCA_BACKGROUND_LAUNCH=1; never show or focus a window. Evidence files go under ./artifacts/ in this package. The read-only scratch clone of upstream at /tmp/porter-crash.w8Jsa9JO/ironorca is only read from, never written to; scratch work goes into a private directory made with mktemp -d under /tmp. (The full Constraints section is in the plan file.)
Start sha: 7071ca80328fbea483fc016b4e164b5d83418988
Diff against the start snapshot: git diff 7071ca80328fbea483fc016b4e164b5d83418988 -- src (the task's only product file; the package files under .dev/tasks are evidence and ledger, not product):

diff --git a/src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts b/src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts
index 5c4b9420dc5..ea678587a81 100644
--- a/src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts
+++ b/src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts
@@ -6,8 +6,7 @@ import {
   devicePrincipalOf
 } from './pairing/device-principal'
 import type { AuthenticatedMobileSocket } from '../mobile/mobile-socket-wiring'
-import type { RpcContext, RpcRequest } from '../core'
-import type { DeviceEntry } from './pairing/device-entry'
+import type { RpcRequest } from '../core'
 import type { WebSocketTransport } from '../transports/websocket/ws-transport'
 import { RuntimeRpcMobilePairingDispatch } from './runtime-rpc-mobile-pairing-dispatch'
 import type { RpcBinarySender } from '../transports/rpc-binary-sender'
@@ -312,11 +311,4 @@ export class RuntimeRpcWebSocketDispatch extends RuntimeRpcMobilePairingDispatch
       this.pairedDeviceContext(device, authenticatedSocket, ws)
     )
   }
-
-  // Pairing lives above this class in the server chain; RuntimeRpcMobilePairing provides it.
-  protected delegatedPhoneServerOffers(
-    _device: DeviceEntry
-  ): RpcContext['delegatedPhoneServerOffers'] {
-    return undefined
-  }
 }

Codegraph context:
index_state: fresh
checked_at: 2026-12-17T22:25:16Z
worktree_root: /home/coder/workspaces/worktrees/IronOrca/issue-32
projectPath: /home/coder/workspaces/worktrees/IronOrca/issue-32
call codegraph only when index_state: fresh, never to widen scope
Dependents of the deleted method not in the touched set (Grep floor, confirmed by Read; the graph returned no callers): src/main/runtime/rpc/server/runtime-rpc-device-dispatch.ts:127 `delegatedPhoneServerOffers: this.delegatedPhoneServerOffers(device)` inside pairedDeviceContext (line 74); base method at runtime-rpc-device-dispatch.ts:67; override at runtime-rpc-mobile-pairing.ts:35.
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
