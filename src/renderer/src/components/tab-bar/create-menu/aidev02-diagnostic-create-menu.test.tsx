// @vitest-environment happy-dom

// DIAGNOSTIC, to be deleted: which fork default hides the agent rows of the + menu in tab-bar-create-menu-lazy.test.tsx (run 48888466970).
// Each case seeds the same workspace as that test with the shipped defaults, undoes ONE fork default (or none) and asks whether "Claude" is in the menu.
import { DndContext } from '@dnd-kit/core'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { setLocalRuntimeCapabilitiesForTests } from '@/runtime/hosts/capabilities/local-runtime-capabilities'
import { useAppStore } from '@/store'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { Tab, TabGroup } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'
import TabBar from '../TabBar'

const noop = (): void => {}

function seed(overrides: Partial<GlobalSettings>) {
  const worktree = makeWorktree({ id: `${TEST_REPO.id}::/sample`, repoId: TEST_REPO.id })
  const groupId = 'group-1'
  const terminalId = 'term-1'
  const tabId = 'unified-term-1'
  const terminalTab: TerminalTab = {
    id: terminalId,
    worktreeId: worktree.id,
    ptyId: 'pty-1',
    title: 'Terminal 0',
    customTitle: null,
    color: null,
    sortOrder: 0,
    createdAt: 1
  }
  const unifiedTab: Tab = {
    id: tabId,
    entityId: terminalId,
    contentType: 'terminal',
    worktreeId: worktree.id,
    groupId,
    label: 'Terminal 0',
    customLabel: null,
    color: null,
    sortOrder: 0,
    createdAt: 1
  }
  const group: TabGroup = {
    id: groupId,
    worktreeId: worktree.id,
    activeTabId: tabId,
    tabOrder: [tabId]
  }
  useAppStore.setState({
    repos: [TEST_REPO],
    worktreesByRepo: { [TEST_REPO.id]: [worktree] },
    settings: { ...getDefaultSettings('/synthetic'), nativeChatProviders: {}, ...overrides },
    activeWorktreeId: worktree.id,
    activeGroupIdByWorktree: { [worktree.id]: groupId },
    groupsByWorktree: { [worktree.id]: [group] },
    tabsByWorktree: { [worktree.id]: [terminalTab] },
    unifiedTabsByWorktree: { [worktree.id]: [unifiedTab] },
    detectedAgentIds: ['claude', 'codex'],
    isDetectingAgents: false,
    ensureDetectedAgents: async () => ['claude', 'codex']
  })
  return { worktree, groupId, terminalId, terminalTab }
}

async function menuHasClaude(overrides: Partial<GlobalSettings>): Promise<void> {
  const { worktree, groupId, terminalId, terminalTab } = seed(overrides)
  const fallbackTabs = [terminalTab]
  function Harness() {
    const tabs = useAppStore((s) => s.tabsByWorktree[worktree.id] ?? fallbackTabs)
    return (
      <DndContext>
        <TooltipProvider>
          <TabBar
            tabs={tabs}
            activeTabId={terminalId}
            activeTabType="terminal"
            worktreeId={worktree.id}
            groupId={groupId}
            expandedPaneByTabId={{}}
            showAgentLaunchItems
            onActivate={noop}
            onClose={noop}
            onCloseOthers={noop}
            onCloseToRight={noop}
            onCloseToLeft={noop}
            onNewTerminalTab={noop}
            onNewBrowserTab={noop}
            onSetCustomTitle={noop}
            onSetTabColor={noop}
            onTogglePaneExpand={noop}
          />
        </TooltipProvider>
      </DndContext>
    )
  }
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: 'New tab' })
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false })
  fireEvent.click(trigger)
  const menu = await screen.findByRole('menu', {}, { timeout: 10_000 })
  await waitFor(() => expect(within(menu).getByText('Claude')).toBeTruthy(), { timeout: 4_000 })
}

describe('aidev02 diagnostic: which default hides Claude in the + menu', () => {
  let previousApi: typeof window.api | undefined
  beforeEach(() => {
    vi.restoreAllMocks()
    previousApi = window.api
    Object.defineProperty(window, 'api', {
      configurable: true,
      writable: true,
      value: { ui: { setShortcutRecorderFocused: noop } }
    })
    setLocalRuntimeCapabilitiesForTests([])
    useAppStore.setState(useAppStore.getInitialState(), true)
  })
  afterEach(() => {
    cleanup()
    Object.defineProperty(window, 'api', { configurable: true, writable: true, value: previousApi })
    setLocalRuntimeCapabilitiesForTests(null)
    useAppStore.setState(useAppStore.getInitialState(), true)
  })

  it('variant A shipped fork defaults', async () => {
    await menuHasClaude({})
  })
  it('variant B disabledTuiAgents empty (upstream)', async () => {
    await menuHasClaude({ disabledTuiAgents: [] })
  })
  it('variant C tabAutoGenerateTitle off (upstream)', async () => {
    await menuHasClaude({ tabAutoGenerateTitle: false })
  })
  it('variant D experimentalAgentDashboardPopout off (upstream)', async () => {
    await menuHasClaude({ experimentalAgentDashboardPopout: false })
  })
  it('variant E aiVaultSearch absent (upstream)', async () => {
    await menuHasClaude({ aiVaultSearch: undefined })
  })
  it('variant F experimentalAgentHibernation off (upstream)', async () => {
    await menuHasClaude({ experimentalAgentHibernation: false })
  })
  it('variant G editor, terminal and diff defaults of upstream', async () => {
    await menuHasClaude({
      editorAutoSave: false,
      editorMinimapEnabled: false,
      terminalClipboardOnSelect: false,
      diffDefaultView: 'inline',
      terminalRightClickToPaste: false
    })
  })
})
