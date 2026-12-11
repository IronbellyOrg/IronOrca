// aidev02 fork test (kept behavior: agent-sleep)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type {
  TerminalLayoutSnapshot,
  TerminalTab
} from '../../../../../shared/workspace-layout/terminal-tab-types'

// The real coordinator and the real planner run on a fixed store: only the store, the in-flight
// sleep tracker, the PTY owner lookup, pane output and window visibility are replaced.
const mocked: { state: unknown } = vi.hoisted(() => ({ state: {} }))

vi.mock('@/store/index', () => ({ useAppStore: { getState: () => mocked.state } }))
vi.mock('@/store/terminals/agent-pane-sleep-in-flight', () => ({
  trackAgentPaneSleep: (_paneKey: string, sleep: () => Promise<void>) => sleep()
}))
vi.mock('../../workspace/ownership/terminal-worktree-route', () => ({
  resolveTerminalPtyOwner: () => ({ kind: 'non-runtime' })
}))
vi.mock('./agent-hibernation-output-activity', () => ({
  getAgentHibernationOutputSignature: () => 'quiet'
}))
vi.mock('../../window-activity/window-park-visibility', () => ({
  getWindowParkVisible: () => true,
  subscribeWindowParkVisibility: () => () => {}
}))

import { DEFAULT_AGENT_HIBERNATION_IDLE_MS } from './agent-hibernation-planner'
import {
  startAgentHibernationCoordinator,
  stopAgentHibernationCoordinator
} from './agent-hibernation-coordinator'
import { observeHibernationPtyBindings } from './agent-hibernation-pane-age'

const IDLE = DEFAULT_AGENT_HIBERNATION_IDLE_MS
const NOW = 2_000_000
// The coordinator finished long ago; its worker settled one idle window ago, which is later.
const COORDINATOR_DONE_AT = NOW - IDLE - 100_000
const WORKER_SETTLED_AT = NOW - IDLE - 1
const COORDINATOR_LEAF = '11111111-1111-4111-8111-111111111111'
const WORKER_LEAF = '22222222-2222-4222-8222-222222222222'
const COORDINATOR_KEY = `tab-1:${COORDINATOR_LEAF}`
const WORKER_KEY = `tab-2:${WORKER_LEAF}`

const coordinatorTab: TerminalTab = {
  id: 'tab-1',
  ptyId: null,
  worktreeId: 'wt-bg',
  title: 'Agent',
  customTitle: null,
  color: null,
  sortOrder: 0,
  createdAt: 1
}
const coordinatorLayout: TerminalLayoutSnapshot = {
  root: { type: 'leaf', leafId: COORDINATOR_LEAF },
  activeLeafId: COORDINATOR_LEAF,
  expandedLeafId: null,
  ptyIdsByLeafId: { [COORDINATOR_LEAF]: 'pty-1' }
}

function agent(overrides: Partial<AgentStatusEntry>): AgentStatusEntry {
  return {
    state: 'done',
    prompt: 'make it so',
    updatedAt: COORDINATOR_DONE_AT,
    stateStartedAt: COORDINATOR_DONE_AT,
    paneKey: COORDINATOR_KEY,
    tabId: 'tab-1',
    worktreeId: 'wt-bg',
    agentType: 'claude',
    providerSession: { key: 'session_id', id: 'session-1' },
    stateHistory: [],
    ...overrides
  }
}

// The worker's tab is not mounted here, so only the coordinator pane can ever be planned.
function worker(dispatchStatus: 'dispatched' | 'completed'): AgentStatusEntry {
  return agent({
    paneKey: WORKER_KEY,
    tabId: 'tab-2',
    worktreeId: 'wt-other',
    stateStartedAt: WORKER_SETTLED_AT,
    updatedAt: WORKER_SETTLED_AT,
    orchestration: {
      taskId: 'task-1',
      dispatchId: 'ctx-1',
      dispatchStatus,
      parentPaneKey: COORDINATOR_KEY
    }
  })
}

function installStore(entries: AgentStatusEntry[]) {
  const shutdown = vi.fn().mockResolvedValue(undefined)
  const statuses = new Map(entries.map((entry) => [entry.paneKey, entry]))
  mocked.state = {
    settings: { experimentalAgentHibernation: true, agentHibernationIdleMs: IDLE },
    activeWorktreeId: 'wt-active',
    tabsByWorktree: { 'wt-bg': [coordinatorTab] },
    terminalLayoutsByTabId: { 'tab-1': coordinatorLayout },
    ptyIdsByTabId: { 'tab-1': ['pty-1'] },
    agentStatusByPaneKey: statuses,
    sleepingAgentSessionsByPaneKey: {},
    lastTerminalInputAtByPaneKey: {},
    shutdownCompletedAgentPaneForHibernation: shutdown
  }
  // A PTY binding first seen long before now, as earlier ticks would have left it; a first-seen
  // binding gets a fresh idle window and could not sleep at all.
  observeHibernationPtyBindings({
    tabsByWorktree: { 'wt-bg': [coordinatorTab] },
    terminalLayoutsByTabId: { 'tab-1': coordinatorLayout },
    now: NOW - IDLE - 60_000,
    idleMs: IDLE
  })
  return { shutdown, statuses }
}

async function runTicks(count: number): Promise<void> {
  for (let tick = 0; tick < count; tick += 1) {
    await vi.advanceTimersByTimeAsync(1000)
  }
}

const SLEPT_COORDINATOR = expect.objectContaining({
  paneKey: COORDINATOR_KEY,
  tabId: 'tab-1',
  leafId: COORDINATOR_LEAF,
  ptyId: 'pty-1'
})

describe('agent sleep coordinator end to end with workers (aidev02 agent-sleep)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('window', { api: { pty: { getTerminalAttention: async () => ({}) } } })
  })

  afterEach(() => {
    stopAgentHibernationCoordinator()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('hibernates an idle coordinator that has no worker on the second stable tick', async () => {
    const { shutdown } = installStore([agent({})])
    startAgentHibernationCoordinator({ intervalMs: 1000, now: () => NOW })

    await runTicks(1)
    expect(shutdown).not.toHaveBeenCalled()
    await runTicks(1)
    expect(shutdown).toHaveBeenCalledTimes(1)
    expect(shutdown).toHaveBeenCalledWith('wt-bg', SLEPT_COORDINATOR)
  })

  it('does not hibernate a coordinator while a worker dispatch is open', async () => {
    const { shutdown } = installStore([agent({}), worker('dispatched')])
    startAgentHibernationCoordinator({ intervalMs: 1000, now: () => NOW })

    await runTicks(4)
    expect(shutdown).not.toHaveBeenCalled()
  })

  it('hibernates a coordinator whose worker settled, its re-check seeing that worker', async () => {
    const { shutdown } = installStore([agent({}), worker('completed')])
    startAgentHibernationCoordinator({ intervalMs: 1000, now: () => NOW })

    await runTicks(1)
    expect(shutdown).not.toHaveBeenCalled()
    await runTicks(1)
    expect(shutdown).toHaveBeenCalledTimes(1)
    expect(shutdown).toHaveBeenCalledWith('wt-bg', SLEPT_COORDINATOR)
  })

  it('does not hibernate a coordinator whose worker opens a dispatch before the re-check', async () => {
    const { shutdown, statuses } = installStore([agent({}), worker('completed')])
    let nowReads = 0
    startAgentHibernationCoordinator({
      intervalMs: 1000,
      now: () => {
        nowReads += 1
        // Reads 1 and 2 are the two confirming plans; read 3 is the re-check of the one pane.
        if (nowReads === 3) {
          statuses.set(WORKER_KEY, worker('dispatched'))
        }
        return NOW
      }
    })

    await runTicks(2)
    expect(nowReads).toBeGreaterThanOrEqual(3)
    expect(shutdown).not.toHaveBeenCalled()
  })
})
