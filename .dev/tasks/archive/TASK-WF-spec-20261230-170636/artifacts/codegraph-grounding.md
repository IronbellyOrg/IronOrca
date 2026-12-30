# Codegraph grounding

## Run state

- index_state: error
- checked_at: 2026-12-30T17:06:58Z
- worktree_root: . (repository root; the absolute path is left out because the repository is public)
- projectPath: . (same)
- access: none (floor: Grep, Glob, Read)
- tokens: graph:parse_failed (status answered "Changes since index: unknown" and reported an interrupted index run)

## Resolved symbols

- `materializePendingMobileSessionTerminal`: `src/main/runtime/session-lifecycle/projection/restored-pane-materialize.ts:224`; the guard is at line 245.
- `ensureRestoredPaneStarted` (line 68) and `startRestoredPaneTerminal` (line 121) in the same file.
- `restartPane`: `src/shared/workspace-layout/commands/workspace-layout-process-commands.ts:62`; drops the leaf's `ptyId` and `incarnationId`.
- Stamp save: `src/shared/workspace-layout/persistence/workspace-layout-save.ts:147`; only leaves with an `incarnationId` write one.
- Stamp preserve on renderer saves: `src/main/persistence/runtime-authored-workspace-session-fields.ts:41`; only for unchanged bindings.
- `clearReplacedPaneBinding`: `src/main/persistence/loading-store/terminal-bindings/replaced-pane-binding.ts:20`; deletes the stamp.
- Ownership manifest: `.aidev02/ownership.json`, `.aidev02/mutations/agent-sleep.patch`, `.aidev02/proof/manifest-check.sh`.

## Dependents

- `materializePendingMobileSessionTerminal` is called only by `startRestoredPaneTerminal` (same file, line 144).
- `startRestoredPaneTerminal` is overridden in `src/main/runtime/terminal/lifecycle/replaced-pane-stop.ts` and `src/main/runtime/session-tabs/layout/main-layout-agent-launch-tabs.ts`; both call the base.
- `ensureRestoredPaneStarted` is called from: `restored-pane-materialize.ts` (slept wake, Reopen, WSL Start), `session-lifecycle/projection/perform-mobile-session-pty-records-refresh.ts`, `terminal/lifecycle/replaced-pane-stop.ts`, `terminal/surface/restored-handle-pane-start.ts`, `orchestration/mailbox/routing/slept-pane-resume.ts`, `workspaces/sleep/workspace-sleep-runtime.ts` (all under `src/main/runtime/`).

## Pre-check

- Files and symbols named by the three tasks: present (the new test file does not exist yet, as expected).
- Listed dependents: confirmed by a text search of `src/main`.
- Dependents of the touched guard that no task names: none found.
- Manifest validator on the unchanged tree prints `[]`; `agent-sleep.patch` applies to the unchanged tree.
- Not run: any test, type check or lint (no `node_modules`).
- The 299 counted lines are from a text count of non-blank, non-comment lines, not from `oxlint`.
