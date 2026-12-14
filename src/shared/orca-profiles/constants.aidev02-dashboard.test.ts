// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { describe, expect, it } from 'vitest'
import { getDefaultSettings } from './constants'

describe('aidev02 shipped dashboard defaults', () => {
  it('opens the agent dashboard in its in-window mode, with no stored mode or idle choice', () => {
    const settings = getDefaultSettings('/tmp')
    expect(settings.experimentalAgentDashboardPopout).toBe(true)
    expect(settings.experimentalAgentDashboardMode).toBeUndefined()
    expect(settings.experimentalAgentDashboardShowIdle).toBeUndefined()
  })
})
