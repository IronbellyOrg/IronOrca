import { describe, expect, it, vi } from 'vitest'
import type { SleepingAgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session/workspace-session-state-types'
import { committingSpawn } from '../../terminal/layout/bind-first-pane.test-fixture'
import {
  setupLayoutOwnerRuntime,
  WORKTREE_ID
} from '../../terminal/layout/orca-runtime-layout-owner-start-fixture'

const TAB_ID = '11111111-1111-4111-8111-111111111111'
const LEAF_ID = '22222222-2222-4222-8222-222222222222'
const PANE_KEY = `${TAB_ID}:${LEAF_ID}`
const PANE = { worktreeId: WORKTREE_ID, tabId: TAB_ID, leafId: LEAF_ID }

const record: SleepingAgentSessionRecord = {
  paneKey: PANE_KEY,
  tabId: TAB_ID,
  worktreeId: WORKTREE_ID,
  agent: 'claude',
  providerSession: { key: 'session_id', id: 'session-a' },
  prompt: 'task',
  state: 'done',
  origin: 'worktree-sleep',
  capturedAt: 1,
  updatedAt: 1
}

/** A saved Claude tab with one pane and no terminal yet; spawns here write no terminal stamp. */
function restoredClaudePane() {
  const { runtime, store, spawn } = setupLayoutOwnerRuntime()
  // No default flags, so the launch command reads the same on every platform.
  Object.assign(store, { getSettings: () => ({ agentDefaultArgs: { claude: '' } }) })
  const save = (change: Partial<WorkspaceSessionState>): void => {
    store.setWorkspaceSession({ ...store.getWorkspaceSession(), ...change })
  }
  save({
    tabsByWorktree: {
      [WORKTREE_ID]: [
        {
          id: TAB_ID,
          ptyId: null,
          worktreeId: WORKTREE_ID,
          title: 'claude',
          customTitle: null,
          color: null,
          sortOrder: 0,
          createdAt: 1,
          launchAgent: 'claude'
        }
      ]
    },
    terminalLayoutsByTabId: {
      [TAB_ID]: {
        root: { type: 'leaf', leafId: LEAF_ID },
        activeLeafId: LEAF_ID,
        expandedLeafId: null
      }
    }
  })
  const stampTerminal = (): void =>
    save({ terminalPtyIncarnationsByPaneKey: { [PANE_KEY]: 'incarnation-1' } })
  const spawnedCommand = () => {
    const args: Record<string, unknown> | undefined = spawn.mock.lastCall?.[0]
    return args?.command
  }
  return { runtime, store, spawn, save, stampTerminal, spawnedCommand }
}

/** Lets a real workspace sleep see and stop the pane's terminals. */
function makeSleepable({ runtime, store, spawn }: ReturnType<typeof restoredClaudePane>) {
  const live = new Set<string>()
  const resolved = { id: WORKTREE_ID, repoId: 'repo-1', path: '/workspace', connectionId: null }
  Object.assign(store, { getAllWorktreeMeta: () => ({}), getWorktreeMeta: () => undefined })
  Object.assign(runtime, {
    resolveWorkspaceSelector: async () => resolved,
    getResolvedWorktreeMap: async () => new Map([[WORKTREE_ID, resolved]]),
    refreshPtyWorktreeRecordsFromController: async () => new Set(live)
  })
  runtime.setPtyController({
    spawn: committingSpawn(runtime, async (args) => {
      const started = await spawn(args)
      live.add(started.id)
      return started
    }),
    write: () => true,
    kill: () => true,
    getForegroundProcess: async () => null,
    stopAndWait: async (ptyId: string) => {
      live.delete(ptyId)
      await runtime.onPtyExit(ptyId, 0)
      return true
    }
  })
}

describe('restored pane of a Claude tab', () => {
  it('opens a plain shell when it had a terminal and has no resume record', async () => {
    const pane = restoredClaudePane()
    makeSleepable(pane)
    const first = await pane.runtime.ensureRestoredPaneStarted(PANE)
    pane.stampTerminal()

    const slept = await pane.runtime.sleepTerminalsForWorktree(`id:${WORKTREE_ID}`)
    expect(slept.stoppedPtyIds).toEqual([first?.id])
    await pane.runtime.ensureRestoredPaneStarted(PANE)

    expect(pane.spawn).toHaveBeenCalledTimes(2)
    expect(pane.spawnedCommand()).toBeUndefined()
  })

  it('launches Claude when it never had a terminal', async () => {
    const pane = restoredClaudePane()

    await pane.runtime.ensureRestoredPaneStarted(PANE)

    expect(pane.spawnedCommand()).toBe('claude')
  })

  it('resumes its conversation when it had a terminal and has a resume record', async () => {
    const pane = restoredClaudePane()
    pane.stampTerminal()
    pane.save({ sleepingAgentSessionsByPaneKey: { [PANE_KEY]: record } })
    Object.assign(pane.runtime, {
      resolveMobileSessionResumeCommand: () => ({
        command: 'claude --resume session-a',
        resumeProviderSession: record.providerSession
      })
    })

    await pane.runtime.ensureRestoredPaneStarted(PANE)

    expect(pane.spawnedCommand()).toBe('claude --resume session-a')
  })

  it('launches Claude on Restart when it has no resume record and no user quit', async () => {
    const pane = restoredClaudePane()
    pane.stampTerminal()
    const layout = pane.store.getWorkspaceSession().terminalLayoutsByTabId[TAB_ID]!
    pane.save({
      terminalLayoutsByTabId: {
        [TAB_ID]: { ...layout, ptyIdsByLeafId: { [LEAF_ID]: 'pty-old' } }
      }
    })

    await pane.runtime.applyLayoutCommand({
      type: 'restartPane',
      workspace: WORKTREE_ID,
      tabId: TAB_ID,
      paneKey: PANE_KEY
    })
    await vi.waitFor(() => expect(pane.spawn).toHaveBeenCalled())

    expect(pane.spawnedCommand()).toBe('claude')
  })
})
