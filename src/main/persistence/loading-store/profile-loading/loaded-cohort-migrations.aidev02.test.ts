// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { describe, expect, it } from 'vitest'
import { getDefaultPersistedState } from '../../../../shared/orca-profiles/constants'
import { LoadedCohortMigrationOperations } from './loaded-cohort-migrations'

function savedProfile(settings: Record<string, unknown>): Record<string, unknown> {
  return { schemaVersion: 1, repos: [], worktreeMeta: {}, settings, ui: {} }
}

// Runs the two steps the load runs for a saved profile that has no audience record yet.
function carriedSettings(saved: Record<string, unknown>) {
  const runtime = { loadNeedsSave: false }
  const cohorts = new LoadedCohortMigrationOperations(runtime)
  const audience = cohorts.captureChatUiLaunchTipAudience(saved)
  const state = cohorts.carryChatUiChoices(getDefaultPersistedState('/home/alice'), saved, audience)
  return { audience, settings: state.settings, needsSave: runtime.loadNeedsSave }
}

describe('aidev02 carry of the retired Chat UI switch to the default surface', () => {
  it('opens every agent in the terminal for Chat UI on with new tabs in the terminal', () => {
    const { audience, settings, needsSave } = carriedSettings(
      savedProfile({ experimentalNativeChat: true, openAgentTabsInChatByDefault: false })
    )
    expect(audience).toMatchObject({ membership: 'eligible', basis: 'chat-ui-off' })
    expect(settings.agentDefaultSurface).toBe('terminal')
    expect(settings.nativeChatProviders).toEqual({})
    expect(needsSave).toBe(true)
  })

  it('resets explicit per-agent chat opt-ins of a terminal-view profile, as upstream does', () => {
    // Upstream drops them: the fork's old carry kept an explicit choice, this one does not.
    const { settings } = carriedSettings(
      savedProfile({
        experimentalNativeChat: true,
        openAgentTabsInChatByDefault: false,
        nativeChatProviders: { codex: true, claude: false }
      })
    )
    expect(settings.agentDefaultSurface).toBe('terminal')
    expect(settings.nativeChatProviders).toEqual({})
  })

  it('keeps chat-first new tabs for a profile that chose them, with its off choices', () => {
    const { audience, settings } = carriedSettings(
      savedProfile({
        experimentalNativeChat: true,
        openAgentTabsInChatByDefault: true,
        nativeChatProviders: { codex: false, claude: true }
      })
    )
    expect(audience).toMatchObject({ membership: 'eligible', basis: 'chat-ui-on' })
    expect(settings.agentDefaultSurface).toBe('chat')
    expect(settings.nativeChatProviders).toEqual({ codex: false })
  })
})
