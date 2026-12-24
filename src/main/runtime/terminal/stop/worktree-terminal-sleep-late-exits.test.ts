import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  setupLayoutOwnerRuntime,
  WORKTREE_ID
} from '../layout/orca-runtime-layout-owner-start-fixture'
import { committingSpawn } from '../layout/bind-first-pane.test-fixture'

/**
 * One pane per entry. The entry names the listing after the stops during which that pane's exit
 * reaches the runtime; 0 is before any of them.
 */
async function serverWithPanes(exitDuringListing: readonly number[]) {
  const { runtime, store } = setupLayoutOwnerRuntime()
  const live = new Set<string>()
  const resolved = { id: WORKTREE_ID, repoId: 'repo-1', path: '/workspace', connectionId: null }
  Object.assign(store, { getAllWorktreeMeta: () => ({}), getWorktreeMeta: () => undefined })
  Object.assign(runtime, {
    resolveWorkspaceSelector: async () => resolved,
    getResolvedWorktreeMap: async () => new Map([[WORKTREE_ID, resolved]])
  })
  const pendingExits = new Map<string, number>()
  const listings = { afterStops: 0, total: 0, onEach: () => {} }
  let minted = 0
  runtime.setPtyController({
    spawn: committingSpawn(runtime, async () => {
      const id = `pty-${++minted}`
      live.add(id)
      return { id }
    }),
    write: () => true,
    kill: () => true,
    getForegroundProcess: async () => null,
    hasPty: (ptyId: string) => live.has(ptyId),
    listProcesses: async () => {
      const processes = [...live].map((id) => ({
        id,
        cwd: '/workspace',
        title: '',
        worktreeId: WORKTREE_ID
      }))
      listings.total += 1
      listings.onEach()
      if (pendingExits.size > 0) {
        listings.afterStops += 1
        for (const [ptyId, listing] of pendingExits) {
          if (listing === listings.afterStops) {
            pendingExits.delete(ptyId)
            await runtime.onPtyExit(ptyId, 0)
          }
        }
      }
      return processes
    },
    stopAndWait: async (ptyId: string) => {
      live.delete(ptyId)
      const listing = exitDuringListing[Number(ptyId.slice('pty-'.length)) - 1] ?? 0
      if (listing === 0) {
        await runtime.onPtyExit(ptyId, 0)
      } else {
        pendingExits.set(ptyId, listing)
      }
      return true
    }
  })
  for (let pane = 0; pane < exitDuringListing.length; pane += 1) {
    await runtime.createTerminal(`id:${WORKTREE_ID}`, {})
  }
  return { runtime, listings }
}

describe('sleeping a workspace whose terminals end one after another', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['all before the check', [0, 0, 0]],
    ['one during the check', [0, 0, 1]],
    ['one during the check and one during its retry', [0, 1, 2]],
    ['one during each of three checks', [1, 2, 3]]
  ])('is verified when they end %s', async (_when, exitDuringListing) => {
    const { runtime } = await serverWithPanes(exitDuringListing)
    const sleep = await runtime.sleepTerminalsForWorktree(`id:${WORKTREE_ID}`)
    expect(sleep).toMatchObject({ stopped: exitDuringListing.length, postStopVerified: true })
  })

  it('stops asking at the deadline when every listing is outdated', async () => {
    const { runtime, listings } = await serverWithPanes([0])
    vi.useFakeTimers({ toFake: ['Date'] })
    listings.total = 0
    listings.onEach = () => {
      vi.setSystemTime(Date.now() + 3_000)
      runtime.onPtySpawned(`other-${listings.total}`)
    }
    await expect(runtime.sleepTerminalsForWorktree(`id:${WORKTREE_ID}`)).rejects.toThrow(
      'terminal_liveness_unavailable'
    )
    // The sleep's own limit is 12 seconds: four listings of three seconds each.
    expect(listings.total).toBe(4)
  })
})
