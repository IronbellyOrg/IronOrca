import { afterEach, expect, it, vi } from 'vitest'
import { setPresenceGated } from '@/attention/agent-auto-ack-presence'
import { createTestStore } from '@/store/testing/app-store-test-fixture'
import { makeTabGroup, makeStructuredChatTab } from '@/store/slices/tabs/tab-group.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { structuredAgentSessionPaneKey } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import type { AgentSessionTurnCompletion } from '../../../../../../shared/agent-session/view/agent-session-turn-completion-wire'
import { isStructuredTab } from '../../../../../../shared/agent-session/view/structured-agent-session-tab'
import { installBrowserNotificationFixture } from '@/web/preload-api/app/browser-notification-test-fixture'

vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => store.getState(),
    setState: (...args: Parameters<typeof store.setState>) => store.setState(...args)
  }
}))

const store = createTestStore()
const { dispatchStructuredPromptAttention, dispatchStructuredTurnCompletionAttention } =
  await import('./structured-attention-dispatch')
const WORKSPACE = 'repo1::/tmp/wt'
const SESSION = 'session-1'
const CHAT_TAB = 'chat-tab'
const paneKey = structuredAgentSessionPaneKey(CHAT_TAB, SESSION)

function seed(sessionId = SESSION): void {
  store.setState({
    repos: [TEST_REPO],
    worktreesByRepo: { repo1: [makeWorktree({ id: WORKSPACE, repoId: 'repo1' })] },
    unifiedTabsByWorktree: {
      [WORKSPACE]: [
        makeStructuredChatTab({
          id: CHAT_TAB,
          worktreeId: WORKSPACE,
          groupId: 'group-1',
          entityId: sessionId,
          agentSessionAgent: 'claude'
        })
      ]
    },
    groupsByWorktree: {
      [WORKSPACE]: [
        makeTabGroup({
          id: 'group-1',
          worktreeId: WORKSPACE,
          activeTabId: CHAT_TAB,
          tabOrder: [CHAT_TAB]
        })
      ]
    },
    activeGroupIdByWorktree: { [WORKSPACE]: 'group-1' },
    activeView: 'terminal',
    activeWorktreeId: 'other-workspace'
  })
}

afterEach(() => {
  setPresenceGated(true)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('delivers structured input and completion to the browser, suppressing read and rebound prompts', async () => {
  vi.useFakeTimers()
  setPresenceGated(false)
  seed()
  const browser = installBrowserNotificationFixture()
  store.setState({
    runtimeEnvironments: [
      {
        id: 'env-1',
        name: 'Paired server',
        createdAt: 1,
        updatedAt: 1,
        lastUsedAt: null,
        runtimeId: null,
        endpoints: [],
        preferredEndpointId: 'endpoint'
      }
    ],
    agentStatusByPaneKey: acceptedAgentStatuses([
      [
        paneKey,
        {
          state: 'working',
          prompt: 'review changes',
          lastAssistantMessage: 'Review ready',
          updatedAt: Date.now(),
          stateStartedAt: Date.now(),
          paneKey,
          worktreeId: WORKSPACE,
          agentType: 'claude',
          stateHistory: []
        }
      ]
    ])
  })
  const tab = store.getState().unifiedTabsByWorktree[WORKSPACE]?.find(isStructuredTab)
  if (!tab) {
    throw new Error('Missing structured tab fixture')
  }
  const scope = {
    executionHostId: 'local',
    wslDistro: null,
    workspaceId: 'host-side-workspace',
    workspaceKind: 'git-worktree'
  } as const
  const prompt = {
    scope,
    sessionId: SESSION,
    promptId: 'prompt-1',
    raisedAt: 1_800,
    journalCursor: { epoch: 'journal-1', sequence: 1 }
  }
  const target = { kind: 'environment', environmentId: 'env-1' } as const
  const read = { sessionId: SESSION, observedCursor: prompt.journalCursor }
  dispatchStructuredPromptAttention(tab, prompt, target)
  await vi.advanceTimersByTimeAsync(0)
  expect(browser.notifications).toHaveLength(1)
  expect(browser.notifications[0]).toMatchObject({
    title: expect.stringContaining('Claude needs input'),
    options: { body: 'Review ready' }
  })
  expect(store.getState().unreadAgentCompletionPanes[paneKey]).toBe('agent-completion')
  expect(browser.dispatch.mock.calls[0]?.[0]).toMatchObject({
    source: 'agent-task-complete',
    surface: 'agent-session',
    worktreeId: WORKSPACE,
    paneKey,
    notificationSourceId: 'runtime:env-1',
    executionHost: 'runtime:env-1'
  })
  const done: AgentSessionTurnCompletion = {
    scope,
    sessionId: SESSION,
    turnId: 'turn-1',
    outcome: 'success',
    completedAt: 1_700,
    journalCursor: { epoch: 'journal-1', sequence: 2 }
  }
  dispatchStructuredTurnCompletionAttention(tab, done, target)
  await vi.advanceTimersByTimeAsync(0)
  expect(browser.notifications).toHaveLength(2)
  expect(browser.notifications[1]).toMatchObject({
    title: expect.stringContaining('Claude finished'),
    options: { body: 'Review ready' }
  })
  store.getState().acknowledgeAgents(
    [paneKey],
    [
      {
        subjectKey: paneKey,
        structured: { ...read, target, observationKey: 'observed-prompt-1' }
      }
    ]
  )
  expect(store.getState().unreadAgentCompletionPanes[paneKey]).toBeUndefined()
  await vi.advanceTimersByTimeAsync(6_000)
  dispatchStructuredPromptAttention(tab, prompt, target, () => read)
  seed('session-2')
  dispatchStructuredPromptAttention(tab, { ...prompt, promptId: 'prompt-2' }, target)
  await vi.advanceTimersByTimeAsync(6_000)
  expect(browser.notifications).toHaveLength(2)
  expect(browser.focus).not.toHaveBeenCalled()
})
