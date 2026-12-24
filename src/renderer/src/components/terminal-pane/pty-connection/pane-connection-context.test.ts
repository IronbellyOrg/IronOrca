// @vitest-environment happy-dom
// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { setWebFloatingRuntimeOwnerResolver } from '@/lib/workspace/ownership/terminal-worktree-route'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import type { ConnectPanePtySession } from './connect-pane-pty-session'
import { initializePaneConnectionContext } from './pane-connection-context'

const initialState = useAppStore.getState()

function floatingSession(): ConnectPanePtySession {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the context reads only the deps and session members seeded here.
  return {
    deps: {
      worktreeId: FLOATING_TERMINAL_WORKTREE_ID,
      tabId: 'tab-1',
      restoredLeafId: null,
      restoredPtyIdByLeafId: null
    },
    cacheKey: 'tab-1:leaf-1',
    launchToken: null,
    paneStartup: undefined,
    tabGeneration: 0,
    terminalRecoveryGeneration: 0
  } as unknown as ConnectPanePtySession
}

beforeEach(() => {
  // Web-realistic state: pairing leaves the settings preference null, and the runtimeEnvironments
  // slice is still empty when the pane first connects (it fills from an async list()).
  useAppStore.setState({
    settings: { ...getDefaultSettings('/home/test'), activeRuntimeEnvironmentId: null },
    runtimeEnvironments: []
  })
})

afterEach(() => {
  setWebFloatingRuntimeOwnerResolver(null)
  useAppStore.setState(initialState, true)
})

describe('pane connection context for the floating terminal', () => {
  it('routes the web client floating terminal to the paired runtime before any catalog or preference is loaded', () => {
    setWebFloatingRuntimeOwnerResolver(() => 'env-web')
    const session = floatingSession()

    initializePaneConnectionContext(session, useAppStore.getState())

    expect(session.terminalWorktreeRoute).toEqual({ runtimeEnvironmentId: 'env-web' })
    expect(session.explicitRuntimeEnvironmentId).toBe('env-web')
    expect(session.runtimeEnvironmentId).toBe('env-web')
    expect(session.terminalOwnerUnresolved).toBe(false)
    expect(session.connectionOwnerHydrating).toBe(false)
  })

  it('keeps the floating terminal local when the web owner resolver finds no environment', () => {
    setWebFloatingRuntimeOwnerResolver(() => null)
    const session = floatingSession()

    initializePaneConnectionContext(session, useAppStore.getState())

    expect(session.terminalWorktreeRoute).toEqual({ runtimeEnvironmentId: null })
    expect(session.explicitRuntimeEnvironmentId).toBeNull()
    expect(session.runtimeEnvironmentId).toBeNull()
    expect(session.terminalOwnerUnresolved).toBe(false)
  })
})
