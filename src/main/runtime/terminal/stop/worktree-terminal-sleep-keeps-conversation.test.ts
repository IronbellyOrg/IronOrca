import { describe, expect, it } from 'vitest'
import { setupTerminals, WORKTREE_ID } from '../layout/orca-runtime-layout-owner-start-fixture'

/** One pane whose agent ends with status 0 when it is stopped, as Claude Code 2.1.353 does. */
async function serverWithPane(markArrives: 'before the stop answers' | 'after the sleep') {
  const userQuits: string[] = []
  const { runtime, terminals } = await setupTerminals(1, {
    retireAgentHookCompatibilityAuthority: (paneKey, options) => {
      if (options?.userEnded !== undefined) {
        userQuits.push(paneKey)
      }
      return false
    }
  })
  const ptyId = terminals[0]!.ptyId!
  let live = true
  const agentEnds = () => runtime.onPtyData(ptyId, '\x1b]133;D;0\x07', 1)
  runtime.setPtyController({
    write: () => true,
    kill: () => true,
    getForegroundProcess: async () => null,
    hasPty: () => live,
    listProcesses: async () =>
      live ? [{ id: ptyId, cwd: '/workspace', title: '', worktreeId: WORKTREE_ID }] : [],
    stopAndWait: async () => {
      live = false
      if (markArrives === 'before the stop answers') {
        agentEnds()
      }
      return true
    }
  })
  return { runtime, userQuits, agentEnds }
}

describe('an agent that ends with status 0', () => {
  it('keeps its conversation when a sleep stopped it', async () => {
    const { runtime, userQuits } = await serverWithPane('before the stop answers')
    const sleep = await runtime.sleepTerminalsForWorktree(`id:${WORKTREE_ID}`)
    expect(sleep).toMatchObject({ stopped: 1, postStopVerified: true })
    expect(userQuits).toEqual([])
  })

  it('keeps its conversation when the mark arrives just after the sleep', async () => {
    const { runtime, userQuits, agentEnds } = await serverWithPane('after the sleep')
    await runtime.sleepTerminalsForWorktree(`id:${WORKTREE_ID}`)
    agentEnds()
    expect(userQuits).toEqual([])
  })

  it('ends its conversation when its user quit it', async () => {
    const { userQuits, agentEnds } = await serverWithPane('after the sleep')
    agentEnds()
    expect(userQuits).toHaveLength(1)
  })
})
