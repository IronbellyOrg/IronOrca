// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { describe, expect, it, vi } from 'vitest'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'
import { setupLayoutOwnerRuntime } from '../layout/orca-runtime-layout-owner-start-fixture'

const FLOATING_ROOT = '/srv/floating-root'

// The launch scope names the floating root as its path, as resolveTerminalWorkspaceLaunchTarget does
// for the sentinel; what is pinned is how a requested cwd reaches the spawn call from that root.
async function spawnedArgsFor(requestedCwd: string): Promise<unknown> {
  const { runtime, spawn } = setupLayoutOwnerRuntime()
  Object.assign(runtime, {
    resolveTerminalWorkspaceLaunchScope: vi.fn(async () => ({
      id: FLOATING_TERMINAL_WORKTREE_ID,
      path: FLOATING_ROOT,
      connectionId: null,
      repo: null,
      folderWorkspace: null
    }))
  })
  await runtime.createTerminal(`id:${FLOATING_TERMINAL_WORKTREE_ID}`, { cwd: requestedCwd })
  expect(spawn).toHaveBeenCalledTimes(1)
  return spawn.mock.calls[0]?.[0]
}

describe.skipIf(process.platform === 'win32')('aidev02 floating terminal spawn cwd', () => {
  it('starts a floating terminal in the requested absolute cwd', async () => {
    expect(await spawnedArgsFor('/srv/other/project')).toMatchObject({ cwd: '/srv/other/project' })
  })

  it('joins a non-absolute cwd onto the floating root instead of expanding it', async () => {
    // Why the RPC handler must forward an expanded path: a raw ~/workspaces lands under the root.
    expect(await spawnedArgsFor('~/workspaces')).toMatchObject({
      cwd: `${FLOATING_ROOT}/~/workspaces`
    })
  })
})
