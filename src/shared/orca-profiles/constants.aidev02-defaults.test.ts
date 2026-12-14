// aidev02 fork test (kept behavior: defaults-and-floating-workspace, agent-sleep, session-search)
import { describe, expect, it } from 'vitest'
import { getDefaultSettings } from './constants'

describe('aidev02 shipped defaults', () => {
  it('ships the fork editor, terminal, diff and tab defaults', () => {
    const settings = getDefaultSettings('/home/coder')
    expect(settings).toMatchObject({
      editorAutoSave: true,
      editorMinimapEnabled: true,
      terminalClipboardOnSelect: true,
      terminalScrollbackRows: 25_000,
      diffDefaultView: 'side-by-side',
      tabAutoGenerateTitle: true
    })
  })

  it('turns right-click paste on whatever the platform is', () => {
    expect(getDefaultSettings('/home/coder').terminalRightClickToPaste).toBe(true)
  })

  it('ships session search on with a 15 day history window', () => {
    expect(getDefaultSettings('/home/coder').aiVaultSearch).toEqual({
      enabled: true,
      historyDays: 15
    })
  })

  it('ships Agent sleep and the dashboard popout on, with the one-time conversion marker set', () => {
    expect(getDefaultSettings('/home/coder')).toMatchObject({
      experimentalAgentHibernation: true,
      agentHibernationDefaultedOn: true,
      experimentalAgentDashboardPopout: true
    })
  })

  it('keeps the Auggie agent out of new installs', () => {
    expect(getDefaultSettings('/home/coder').disabledTuiAgents).toContain('aug')
  })

  it('puts the default workspace folder at <home>/workspaces/worktrees with the home separator', () => {
    expect(getDefaultSettings('/Users/alice').workspaceDir).toBe(
      '/Users/alice/workspaces/worktrees'
    )
    expect(getDefaultSettings('/Users/alice/').workspaceDir).toBe(
      '/Users/alice/workspaces/worktrees'
    )
    expect(getDefaultSettings('C:\\Users\\alice').workspaceDir).toBe(
      'C:\\Users\\alice\\workspaces\\worktrees'
    )
  })
})
