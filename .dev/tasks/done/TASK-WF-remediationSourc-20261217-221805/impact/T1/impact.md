---
status: partial
caller: sc-implement-protocol
index_state: fresh
checked_at: 2026-12-17T22:25:16Z
advisory: false
degraded: [graph:ambiguous, graph:empty]
contract_path: /home/coder/workspaces/worktrees/IronOrca/issue-32/.dev/tasks/to-do/TASK-WF-remediationSourc-20261217-221805/impact/T1/return-contract.yaml
---

## Summary

`delegatedPhoneServerOffers` has three method definitions and one property type, so the name is ambiguous; the queried definition is the stub at `src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts:317`. The graph returned no callers; the Grep floor found one production call, `this.delegatedPhoneServerOffers(device)` at `src/main/runtime/rpc/server/runtime-rpc-device-dispatch.ts:127` inside `pairedDeviceContext`, which is confirmed by Read.

| symbol                     | definition                                                            | prod (shown/total) | test (shown/total) | transitive | truncated |
| -------------------------- | --------------------------------------------------------------------- | ------------------ | ------------------ | ---------- | --------- |
| delegatedPhoneServerOffers | src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts:317-321 | 1/1 (grep)         | 0/0                | 0          | false     |

## How to read this

Rows locate code and are not citations until marked `call-site-verified`. An empty list never proves there are no dependents. While `advisory: true`, nothing here may change a severity, gate or verdict.

## Readiness

| field         | value                                              |
| ------------- | -------------------------------------------------- |
| access        | mcp                                                |
| index_state   | fresh                                              |
| checked_at    | 2026-12-17T22:25:16Z                               |
| cli_version   | 1.6.2                                              |
| pin           | 1.6.2                                              |
| pin_match     | true                                               |
| worktree_root | /home/coder/workspaces/worktrees/IronOrca/issue-32 |

## Input

Symbols: delegatedPhoneServerOffers

## Definitions

| name                       | file:start-end                                                        | kind   | mapped_by |
| -------------------------- | --------------------------------------------------------------------- | ------ | --------- |
| delegatedPhoneServerOffers | src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts:317-321 | method | name      |

### Ambiguous

- src/main/runtime/rpc/core.ts:242 (property type)
- src/main/runtime/rpc/server/runtime-rpc-device-dispatch.ts:67 (base method)
- src/main/runtime/rpc/server/runtime-rpc-mobile-pairing.ts:35 (override, most-derived)

## Production dependents

| caller              | file                                                       | def_line | call_site_line | resolution         | hop | source |
| ------------------- | ---------------------------------------------------------- | -------- | -------------- | ------------------ | --- | ------ |
| pairedDeviceContext | src/main/runtime/rpc/server/runtime-rpc-device-dispatch.ts | 74       | 127            | call-site-verified | 1   | grep   |

## Test dependents

None found in the index (an empty list is not proof of absence).

## Limits

prod 1/1, test 0/0, call sites verified 1, unresolved 0, dropped 0.

## Degraded and fallbacks

- `graph:ambiguous`: four symbols share the name; the stub at websocket-dispatch.ts:317 was selected by file.
- `graph:empty`: `codegraph_callers` returned no rows; the Grep floor supplied the one call.
