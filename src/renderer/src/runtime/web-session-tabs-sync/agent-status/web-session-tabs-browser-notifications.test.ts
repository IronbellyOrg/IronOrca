import { afterEach, expect, it, vi } from 'vitest'
import type { RuntimeMobileSessionTabsResult } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { toWebTerminalSurfaceTabId } from '../../../../../shared/workspace-layout/terminal-surface-id'
import { installBrowserNotificationFixture } from '@/web/preload-api/app/browser-notification-test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { useAppStore } from '@/store'
import { resetAgentHookCompletionNotificationCoordinators } from '@/components/terminal-pane/agent-completion/hook-lane/agent-hook-completion-notifications'
import { applyWebSessionTabsSnapshot } from '../snapshots/snapshot-api'
import { applyWebSessionTabsStorePatch } from '../snapshots/store-patch'
import { decideWebSessionTabsSnapshot } from '../tracking/tracking-decisions'
import { resetWebSessionTabsSnapshotFreshnessForTests } from '../tracking/tracking-lifecycle'

const ENVIRONMENT_ID = 'web-env-1'
const WORKTREE_ID = 'repo::/worktree'
const HOST_TAB_ID = 'host-tab-1'
const LEAF_ID = '11111111-1111-4111-8111-111111111111'
const NOW = 1_700_000_000_000
const initialState = useAppStore.getInitialState()

function makeAgentSnapshot(
  snapshotVersion: number,
  updatedAt: number,
  turnCompletedAt?: number,
  state: 'working' | 'done' = 'working',
  stateStartedAt = NOW
): RuntimeMobileSessionTabsResult {
  return {
    worktree: WORKTREE_ID,
    publicationEpoch: 'epoch-1',
    snapshotVersion,
    activeGroupId: 'host-group-1',
    activeTabId: HOST_TAB_ID,
    activeTabType: 'terminal',
    tabs: [
      {
        type: 'terminal',
        id: `${HOST_TAB_ID}::${LEAF_ID}`,
        title: 'Claude working',
        parentTabId: HOST_TAB_ID,
        leafId: LEAF_ID,
        isActive: true,
        status: 'ready',
        terminal: 'terminal-1',
        ...(turnCompletedAt !== undefined ? { turnCompletedAt } : {}),
        agentStatus: {
          state,
          prompt: 'review the PR',
          updatedAt,
          stateStartedAt,
          agentType: 'claude',
          paneKey: makePaneKey(HOST_TAB_ID, LEAF_ID),
          tabId: HOST_TAB_ID,
          worktreeId: WORKTREE_ID,
          stateHistory: []
        }
      }
    ]
  }
}

function applySnapshot(snapshot: RuntimeMobileSessionTabsResult, live: boolean): void {
  const decision = decideWebSessionTabsSnapshot(snapshot, ENVIRONMENT_ID)
  applyWebSessionTabsStorePatch(
    (state) => applyWebSessionTabsSnapshot(state, snapshot, ENVIRONMENT_ID, NOW),
    { frames: [{ environmentId: ENVIRONMENT_ID, worktreeId: snapshot.worktree, decision }] },
    snapshot,
    live
  )
}

afterEach(() => {
  resetAgentHookCompletionNotificationCoordinators()
  resetWebSessionTabsSnapshotFreshnessForTests()
  useAppStore.setState(initialState, true)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('delivers an accepted host completion through the real observation lane to the browser once', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  useAppStore.setState(initialState, true)
  resetAgentHookCompletionNotificationCoordinators()
  resetWebSessionTabsSnapshotFreshnessForTests()
  const browser = installBrowserNotificationFixture()
  useAppStore.setState({
    repos: [TEST_REPO],
    worktreesByRepo: {
      [TEST_REPO.id]: [
        makeWorktree({
          id: WORKTREE_ID,
          repoId: TEST_REPO.id,
          displayName: 'Review workspace'
        })
      ]
    }
  })
  applySnapshot(makeAgentSnapshot(0, NOW - 1_000, NOW - 1_000, 'done', NOW - 2_000), false)
  await vi.advanceTimersByTimeAsync(1_500)
  expect(browser.notifications).toHaveLength(0)
  applySnapshot(makeAgentSnapshot(1, NOW), false)
  await vi.advanceTimersByTimeAsync(1_500)
  expect(browser.notifications).toHaveLength(0)
  applySnapshot(makeAgentSnapshot(2, NOW + 2_000, NOW + 2_000), true)
  await vi.advanceTimersByTimeAsync(1_500)
  expect(browser.notifications).toHaveLength(1)
  expect(browser.notifications[0]).toMatchObject({
    title: expect.stringContaining('Review workspace - Claude finished'),
    options: { body: 'Claude finished.', tag: expect.any(String) }
  })
  expect(browser.dispatch.mock.calls[0]?.[0]).toMatchObject({
    source: 'agent-task-complete',
    worktreeId: WORKTREE_ID,
    paneKey: makePaneKey(toWebTerminalSurfaceTabId(HOST_TAB_ID), LEAF_ID)
  })
  expect(useAppStore.getState().unreadAgentCompletionPanes).toHaveProperty(
    makePaneKey(toWebTerminalSurfaceTabId(HOST_TAB_ID), LEAF_ID)
  )
  await vi.advanceTimersByTimeAsync(6_000)
  applySnapshot(makeAgentSnapshot(3, NOW + 3_000, NOW + 2_000, 'done'), true)
  applySnapshot(makeAgentSnapshot(4, NOW + 4_000, NOW + 2_000, 'done'), false)
  applySnapshot(makeAgentSnapshot(2, NOW + 2_000, NOW + 2_000), true)
  await vi.advanceTimersByTimeAsync(6_000)
  expect(browser.notifications).toHaveLength(1)
  expect(browser.focus).not.toHaveBeenCalled()
})
