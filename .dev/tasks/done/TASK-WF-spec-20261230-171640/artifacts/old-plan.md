---
schema: workflow-plan/1.2
source: ./source.md
strategy: systematic
depth: quick
slug: TASK-WF-spec-20261230-170636
version: '1'
priority: Medium
created_date: '2026-12-30'
---

# Keep a quit conversation ended after sleep and wake (issue 65)

Source: ./source.md
Goal: A restored pane that already had a terminal and has no resume record wakes as a plain shell. A pane that never had a terminal still launches its tab's agent, a pane with a resume record still resumes, and Restart still launches the agent.

## Constraints

- Change only these files: `src/main/runtime/session-lifecycle/projection/restored-pane-materialize.ts`, the new `restored-pane-quit-wake.test.ts` beside it, `.aidev02/ownership.json`, `.aidev02/mutations/agent-sleep.patch` and `.dev/issues/65/pr-text.md`, plus this package's own records. The two `.aidev02/` files are part of the change under source requirement R3.
- Nothing about sleep or the tab's agent mark changes.
- No commit, push, pull request or GitHub write. No release, re-pin or image change.
- The repository is public. No committed file (evidence logs under `./artifacts/` included) may hold a private repository name or path, a private log, an absolute local path, a user name or a secret. Replace the repository root in command output with `.`.
- Run tests with `ORCA_BACKGROUND_LAUNCH=1`. Never run raw `tsc`.
- At planning time this checkout had no `node_modules` and `pnpm` was not on `PATH` (Node 24 and `corepack` were present). Dependencies must be available before any test or check runs. If they cannot be installed under the executor's permissions, stop and report blocked. Do not record a check as passed without running it.
- If an existing test fails because it expects the old launch, stop and report it. Do not edit that test or widen the condition.

## Phase 1: Change the launch condition and prove it

## Task 1: Keep a pane that had a terminal from launching its agent afresh

Source requirements R1, R2 and R4.

In `materializePendingMobileSessionTerminal` of `src/main/runtime/session-lifecycle/projection/restored-pane-materialize.ts`, the fresh launch is guarded by `if (resumeStartup === undefined && tab.launchAgent) {`. `session` and `paneKey` are already in scope just above it. Add the pane's terminal stamp to that guard in this form:

```ts
const hadTerminal = session?.terminalPtyIncarnationsByPaneKey?.[paneKey]
if (resumeStartup === undefined && !hadTerminal && tab.launchAgent) {
```

This is the condition of R1 with the lookup held in a local name. Written inline it exceeds the 100-column format width and wraps over several lines, and the file holds about 299 counted lines against the `max-lines` limit of 300 in `.oxlintrc.json`. `config/max-lines-baseline.txt` may not gain an entry. Keep the net growth of counted lines at one. A one-line comment saying why is allowed (comments are not counted).

Add `restored-pane-quit-wake.test.ts` beside that file with `describe('restored pane of a Claude tab')` and these four test names, which Task 2 records:

- `opens a plain shell when it had a terminal and has no resume record`
- `launches Claude when it never had a terminal`
- `resumes its conversation when it had a terminal and has a resume record`
- `launches Claude on Restart when it has no resume record and no user quit`

Every tab has `launchAgent: 'claude'`. Each test asserts, against a hard-coded value, the `command` the new terminal is spawned with. "Had a terminal" means the saved session holds `terminalPtyIncarnationsByPaneKey['<tabId>:<leafId>']`, written by the test itself; no fixture spawn may supply it.

Useful existing pieces:

- `setupLayoutOwnerRuntime` in `src/main/runtime/terminal/layout/orca-runtime-layout-owner-start-fixture.ts` gives a runtime, a session store whose `applyLayoutCommand` runs the real layout command, and a `spawn` mock. Its spawns write no terminal stamp.
- The first three tests start the pane with `runtime.ensureRestoredPaneStarted({ worktreeId, tabId, leafId })`.
- The Restart test seeds the stamp and the pane binding, then sends a `restartPane` layout command. Without the stamp it would only repeat the never-had-a-terminal test. Restart is expected to pass because the command drops the leaf's `ptyId` and `incarnationId` (`src/shared/workspace-layout/commands/workspace-layout-process-commands.ts`), so the save writes no stamp for the pane (`src/shared/workspace-layout/persistence/workspace-layout-save.ts`).
- `kept-resume-restore-veto.test.ts` beside the target shows how to set up a resume record and stub only the resume command.
- A Claude launch that fails to resolve is caught and becomes a plain shell, so the never-had-a-terminal test must pass both with and without the change. That shows the first test is not passing only because the fixture cannot build a launch.

Callers that reach this condition through `ensureRestoredPaneStarted` must keep working: workspace wake (`resumeSleptWorkspaceAgents` and `src/main/runtime/workspaces/sleep/workspace-sleep-runtime.ts`), pane activation (`perform-mobile-session-pty-records-refresh.ts`), the `startPane` and `restartPane` layout commands (`src/main/runtime/terminal/lifecycle/replaced-pane-stop.ts`), Reopen of held panes and Start of WSL-held panes (same target file), `src/main/runtime/terminal/surface/restored-handle-pane-start.ts` and `src/main/runtime/orchestration/mailbox/routing/slept-pane-resume.ts`. In-place restart (`restart-agent-pane-in-place.ts`) needs no change: a failed replacement has already had its stamp removed by `clearReplacedPaneBinding`.

Acceptance criteria:

- A restored Claude-tab pane with a terminal stamp and no resume record spawns with no command.
- A pane with no stamp spawns the Claude launch command; a pane with a stamp and a resume record spawns the resume command for that conversation; Restart on a stamped pane with no record and no user quit spawns the Claude launch command.
- With the guard temporarily put back to its old form, the first test fails and the other three pass. `./artifacts/t1-fail-without-change.log` holds that run; the changed guard is then restored.
- `ORCA_BACKGROUND_LAUNCH=1 pnpm test src/main/runtime/session-lifecycle --maxWorkers=2` passes, and so does the same command over `src/main/runtime/terminal/recovery/restored-pane-start.test.ts`, `src/main/runtime/terminal/launch/agent-launch-pane-main-start.test.ts`, `src/main/runtime/terminal/launch/late-pane-start-after-close.test.ts`, `src/main/runtime/terminal/launch/main-pane-start-reveal.test.ts`, `src/main/runtime/terminal/launch/restart-pane-late-exit.test.ts`, `src/main/runtime/terminal/lifecycle/restart-pane-selected-account.test.ts`, `src/main/runtime/terminal/lifecycle/worker-in-place-replacement.test.ts`, `src/main/runtime/orchestration/mailbox/routing/slept-pane-main-wake.test.ts` and `src/main/runtime/rpc/methods/session-tabs/session-tab-activate-resume-hint.test.ts`. Results are in `./artifacts/t1-tests.log`.
- `pnpm tc:node`, `pnpm exec oxlint` and `pnpm exec oxfmt --check` on the two source files pass, recorded in `./artifacts/t1-checks.log`.

## Phase 2: Keep the change through upstream syncs

## Task 2: Record the change under the agent-sleep behavior in the ownership manifest

Depends on: Task 1

Source requirement R3. `.aidev02/README.md` describes the manifest. `.aidev02/proof/manifest-check.sh` blocks any fork commit that `.aidev02/ownership.json` does not assign, and `.github/workflows/orca-port-proof.yml` runs it on port and sync branches, so a missing entry would not show on this pull request.

In `.aidev02/ownership.json`, under the behavior `agent-sleep`, following how commit `f7cefa48fbf` recorded an earlier fix:

- add `src/main/runtime/session-lifecycle/projection/restored-pane-materialize.ts` and `src/main/runtime/session-lifecycle/projection/restored-pane-quit-wake.test.ts` to `files`, and one `{ "behavior": "agent-sleep", "path": ... }` entry for each to the top-level `rows`;
- add all four test ids to both `tests.recipe` and `tests.survival`. An id is `src/main/runtime/session-lifecycle/projection/restored-pane-quit-wake.test.ts::restored pane of a Claude tab <test name>`, with the test names written in Task 1;
- add the id of `opens a plain shell when it had a terminal and has no resume record` to `break.expect_fail`.

Append to `.aidev02/mutations/agent-sleep.patch` a section that puts the guard in `restored-pane-materialize.ts` back to `if (resumeStartup === undefined && tab.launchAgent) {` and removes the `hadTerminal` line, so no unused name is left.

Leave `commits` unchanged. The fix has no commit id yet, and the validator accepts only 40-hex ids, so no placeholder may be written. Task 3 records the follow-up.

Acceptance criteria:

- `jq -c -f .aidev02/proof/ownership.validate.jq .aidev02/ownership.json` prints `[]`.
- `git apply --check .aidev02/mutations/agent-sleep.patch` succeeds against the changed tree.
- With the patch applied, the `opens a plain shell` test fails and `pnpm tc:node` passes; after `git apply -R` of the same patch, the new test file passes and `git diff --name-only` lists no file outside the Constraints. Both runs are in `./artifacts/t2-mutation.log`. (`sync-survive.sh` needs a clean tree, so it cannot run before a commit.)

## Phase 3: Hand over the pull request text

## Task 3: Write the pull request text

Depends on: Task 2

Source requirement R5. Write `.dev/issues/65/pr-text.md` in plain English for a public pull request: a title, and a body that holds `Fixes #65`, what changed, what was tested, the drawback, a known limit, what changes if pull request 63 merges first, and one step needed before merging.

The drawback: a pane that had a terminal and has no resume record now wakes as a plain shell. This includes an agent that cannot resume, one that crashed, one stopped before its conversation was recorded and one whose launch command was never delivered. It applies to every start that rebuilds a missing terminal, not only wake: opening the pane, Reopen of held panes and Start of WSL-held panes share the condition. Restart still launches the agent.

The known limit: a terminal provider that saves no terminal stamp keeps the old behavior. Which providers those are was not checked.

Pull request 63: check its head again with read-only git (`git fetch origin pull/63/head`, then `git show FETCH_HEAD:<path>`). At planning time it was an open draft at `da1ca5c6e0cc`, and its guard reads `resumeStartup === undefined && fallbackLaunchAgent`, where `fallbackLaunchAgent` is `tab.launchAgent ?? trigger.fallbackLaunchAgent` and only Restart sets the trigger value. If it merges first, the new guard uses `fallbackLaunchAgent` in place of `tab.launchAgent`, the new section of `agent-sleep.patch` must be regenerated and re-checked with `git apply --check`, and the `max-lines` limit must be re-checked.

The step before merging: after the fix is committed, a second commit that touches only `.aidev02/` adds the fix commit's 40-hex id to the `commits` list of `agent-sleep` in `.aidev02/ownership.json`. Merge with a merge commit so that id survives.

Acceptance criteria:

- `.dev/issues/65/pr-text.md` has a title and a body with `Fixes #65`, the drawback with all four named cases, the known limit, the pull request 63 effect with the head that was checked, and the manifest follow-up.
- "What was tested" names only commands recorded as run in `./artifacts/`, with their results, and says the change was not tried in a built app.
- The file holds no private repository name, path or log.
