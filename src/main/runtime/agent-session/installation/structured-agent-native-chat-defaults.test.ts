import { describe, expect, it } from 'vitest'
import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { nativeChatPreferenceFor } from '../../../../shared/agent-launch/choices/structured-native-chat-launch-route'
import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import { STRUCTURED_AGENT_RUNTIME_METADATA } from './structured-agent-runtime-metadata'

// aidev02: every new agent tab opens in the terminal. Upstream's agentDefaultSurface 'terminal'
// is that default, and only an explicit per-agent nativeChatProviders choice routes one to chat.
// A new structured agent upstream fails here if the fresh-profile default stops being terminal.
describe('aidev02 native chat defaults', () => {
  it('opens every structured agent in the terminal on a fresh profile', () => {
    const settings = getDefaultSettings('/home/coder')
    const agents = STRUCTURED_AGENT_RUNTIME_METADATA.map(({ definition }) => definition.agent)
    expect(agents.length).toBeGreaterThan(0)
    expect(settings.agentDefaultSurface).toBe('terminal')
    // Every structured agent is a choosable agent, so the check below covers all of them.
    expect(agents.filter((agent) => !isTuiAgent(agent))).toEqual([])
    expect(
      agents.filter(isTuiAgent).filter((agent) => nativeChatPreferenceFor(settings, agent))
    ).toEqual([])
  })
})
