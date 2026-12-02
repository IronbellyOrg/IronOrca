// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { structuredAgentSessionPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { createTestStore, seedStore } from '@/store/testing/app-store-test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { makeTab, makeLayout } from '@/store/terminals/testing/terminal-tab.test-fixture'
import { makeUnifiedTab, makeTabGroup } from '@/store/slices/tabs/tab-group.test-fixture'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'

const mocks = vi.hoisted(() => {
  const store: { current: ReturnType<typeof createTestStore> | null } = { current: null }
  return { store, focus: vi.fn(() => true), environment: { activeEnvironment: { id: 'host-a' } } }
})
function store() {
  if (!mocks.store.current) {
    throw new Error('Missing store')
  }
  return mocks.store.current
}
vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => store().getState(),
    setState: (...args: Parameters<ReturnType<typeof createTestStore>['setState']>) =>
      store().setState(...args),
    subscribe: () => () => {}
  }
}))
vi.mock('../../runtime/client/web-runtime-session', async (original) => ({
  ...(await original()),
  webRuntimeState: mocks.environment
}))
vi.mock('../preferences/web-ui-state', async (original) => ({
  ...(await original()),
  readLocalWebUIState: () => ({})
}))
vi.mock('@/runtime/rpc/calls/runtime-rpc-call', async (original) =>
  (
    await import('@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture')
  ).runtimeRpcClientWithLayoutApply(await original())
)
vi.mock('@/runtime/workspace-layout/frames/runtime-layout-client', async (original) =>
  (
    await import('@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture')
  ).runtimeLayoutClientWithTestFrames(await original())
)
vi.mock(
  '@/runtime/hosted-terminals/mounted-surfaces/mounted-terminal-tab-registry',
  async (original) => ({
    ...(await original()),
    focusRuntimeTerminalSurface: mocks.focus
  })
)
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }))
import { createWebUiApi } from '../preferences/web-ui-api'
import { createNotificationsApi } from './web-notifications-api'
import { registerTerminalUiRoutingIpcBridge } from '@/hooks/ipc-events/terminal/terminal-ui-routing-ipc-bridge'

const WORKSPACE = 'repo1::/repo1/main'
const OTHER = 'repo1::/repo1/other'
const LEAF = '11111111-1111-4111-a111-111111111111'
const SIBLING = '22222222-2222-4222-a222-222222222222'
class BrowserNotification extends EventTarget {
  static permission = 'granted'
  static latest: BrowserNotification
  closed = false
  constructor() {
    super()
    BrowserNotification.latest = this
  }
  close() {
    this.closed = true
    this.dispatchEvent(new Event('close'))
  }
}
let unsubs: (() => void)[] = []
beforeEach(() => {
  vi.useFakeTimers()
  mocks.environment.activeEnvironment = { id: 'host-a' }
  mocks.store.current = createTestStore()
  mocks.focus.mockClear()
  const ui = createWebUiApi()
  vi.stubGlobal('window', {
    api: {
      ui,
      gh: {},
      session: {
        patch: vi.fn(async () => ({ status: 'applied' })),
        patchEntries: vi.fn(async () => ({ status: 'applied' }))
      }
    },
    focus: vi.fn(),
    isSecureContext: true,
    dispatchEvent: vi.fn()
  })
  vi.stubGlobal('Notification', BrowserNotification)
  vi.stubGlobal('isSecureContext', true)
  vi.spyOn(window, 'focus').mockImplementation(() => {})
  seedStore(store(), {
    worktreesByRepo: {
      repo1: [
        makeWorktree({ id: WORKSPACE, repoId: 'repo1', path: '/repo1/main' }),
        makeWorktree({ id: OTHER, repoId: 'repo1', path: '/repo1/other' })
      ]
    }
  })
  store().getState().setActiveWorktree(OTHER)
  const settings = getDefaultSettings('/tmp')
  settings.notifications.enabled = true
  settings.notifications.suppressWhenFocused = false
  store().setState({
    settings,
    tabsByWorktree: {
      [WORKSPACE]: [makeTab({ id: 'terminal', worktreeId: WORKSPACE, ptyId: 'original' })]
    },
    ptyIdsByTabId: { terminal: ['original', 'sibling'] },
    terminalLayoutsByTabId: {
      terminal: {
        ...makeLayout(),
        root: {
          type: 'split',
          direction: 'horizontal',
          first: { type: 'leaf', leafId: SIBLING },
          second: { type: 'leaf', leafId: LEAF }
        },
        ptyIdsByLeafId: { [LEAF]: 'original', [SIBLING]: 'sibling' }
      }
    }
  })
  unsubs = []
  registerTerminalUiRoutingIpcBridge(unsubs)
})
afterEach(() => {
  unsubs.forEach((unsubscribe) => unsubscribe())
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function alert(
  worktreeId = WORKSPACE,
  paneKey = `terminal:${LEAF}`,
  surface: 'terminal' | 'agent-session' = 'terminal',
  executionHost?: `runtime:${string}`,
  workspaceExecutionHostId?: 'local' | null
) {
  const result = createNotificationsApi().dispatch({
    source: 'test',
    worktreeId,
    paneKey,
    surface,
    executionHost,
    workspaceExecutionHostId
  })
  const notification = BrowserNotification.latest
  notification.dispatchEvent(new Event('show'))
  await result
  expect(window.focus).not.toHaveBeenCalled()
  return () => {
    notification.dispatchEvent(new Event('click'))
    expect(notification.closed).toBe(true)
  }
}
it('clicks through the real routing bridge to the exact split and releases duplicate clicks', async () => {
  const click = await alert()
  expect(store().getState().activeWorktreeId).toBe(OTHER)
  store().setState({
    tabsByWorktree: {
      [WORKSPACE]: [
        makeTab({
          id: 'terminal',
          worktreeId: WORKSPACE,
          ptyId: 'original',
          title: 'Updated title'
        })
      ]
    }
  })
  click()
  click()
  expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
  expect(store().getState().activeTabIdByWorktree[WORKSPACE]).toBe('terminal')
  expect(mocks.focus).toHaveBeenCalledWith('terminal', LEAF, WORKSPACE)
  expect(window.focus).toHaveBeenCalledTimes(1)
})
it.each(['current', 'rebound', 'removed-owner'])(
  'keeps the notification host when same-ID workspaces exist (%s)',
  async (kind) => {
    const hostA = makeWorktree({
      id: WORKSPACE,
      repoId: 'repo1',
      path: '/repo1/main',
      hostId: 'runtime:host-a'
    })
    const hostB = makeWorktree({ ...hostA, hostId: 'runtime:host-b' })
    store().setState({ worktreesByRepo: { repo1: [hostA, hostB] } })
    const click = await alert(WORKSPACE, `terminal:${LEAF}`, 'terminal', 'runtime:host-a')
    store().getState().setActiveWorktree(WORKSPACE, 'runtime:host-b')
    if (kind === 'rebound') {
      store().setState({
        terminalLayoutsByTabId: { terminal: { ...makeLayout(), ptyIdsByLeafId: { [LEAF]: 'new' } } }
      })
    } else if (kind === 'removed-owner') {
      store().setState({ worktreesByRepo: { repo1: [hostB] } })
    }
    click()
    expect(store().getState().activeWorkspaceExecutionHostId).toBe(
      kind === 'removed-owner' ? 'runtime:host-b' : 'runtime:host-a'
    )
    if (kind === 'current') {
      expect(mocks.focus).toHaveBeenCalledWith('terminal', LEAF, WORKSPACE)
    } else {
      expect(mocks.focus).not.toHaveBeenCalled()
    }
  }
)
it('routes the physical workspace host rather than the notification transport host', async () => {
  store().setState({
    worktreesByRepo: {
      repo1: [
        makeWorktree({ id: WORKSPACE, repoId: 'repo1', path: '/repo1/main', hostId: 'local' })
      ]
    }
  })
  const click = await alert(WORKSPACE, `terminal:${LEAF}`, 'terminal', 'runtime:host-a', 'local')
  click()
  expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
  expect(store().getState().activeWorkspaceExecutionHostId).toBe('local')
})
it('does not route an explicitly unknown physical workspace host', async () => {
  const click = await alert(WORKSPACE, `terminal:${LEAF}`, 'terminal', 'runtime:host-a', null)
  click()
  expect(store().getState().activeWorktreeId).toBe(OTHER)
})
it('routes a folder workspace without parsing a repo id', async () => {
  const workspaceId = 'folder:folder-one'
  store().setState({
    folderWorkspaces: [makeFolderWorkspace({ id: 'folder-one' })],
    tabsByWorktree: {
      [workspaceId]: [makeTab({ id: 'terminal', worktreeId: workspaceId, ptyId: 'original' })]
    }
  })
  const click = await alert(workspaceId)
  click()
  expect(store().getState().activeWorkspaceKey).toBe(workspaceId)
  expect(store().getState().activeRepoId).toBeNull()
  expect(mocks.focus).toHaveBeenCalledWith('terminal', LEAF, workspaceId)
})
it.each(['path', 'instanceId'] as const)(
  'rejects a same-ID workspace whose %s changed after delivery',
  async (changedField) => {
    const owner = makeWorktree({
      id: WORKSPACE,
      repoId: 'repo1',
      path: '/repo1/main',
      hostId: 'runtime:host-a',
      instanceId: 'old-instance'
    })
    store().setState({ worktreesByRepo: { repo1: [owner] } })
    const click = await alert(WORKSPACE, `terminal:${LEAF}`, 'terminal', 'runtime:host-a')
    store().setState({
      worktreesByRepo: { repo1: [{ ...owner, [changedField]: '/repo1/replacement' }] }
    })
    click()
    expect(store().getState().activeWorktreeId).toBe(OTHER)
    expect(mocks.focus).not.toHaveBeenCalled()
  }
)
it.each([false, true])('validates a runtime-owned folder root (changed: %s)', async (changed) => {
  const workspaceId = 'folder:folder-one'
  const folder = makeFolderWorkspace({
    id: 'folder-one',
    folderPath: '/folder/original',
    executionHostId: 'runtime:host-a'
  })
  store().setState({
    folderWorkspaces: [folder],
    tabsByWorktree: {
      [workspaceId]: [makeTab({ id: 'terminal', worktreeId: workspaceId, ptyId: 'original' })]
    }
  })
  const click = await alert(workspaceId, `terminal:${LEAF}`, 'terminal', 'runtime:host-a')
  if (changed) {
    store().setState({ folderWorkspaces: [{ ...folder, folderPath: '/folder/replacement' }] })
  }
  click()
  expect(store().getState().activeWorktreeId).toBe(changed ? OTHER : workspaceId)
  if (changed) {
    expect(mocks.focus).not.toHaveBeenCalled()
  } else {
    expect(mocks.focus).toHaveBeenCalledWith('terminal', LEAF, workspaceId)
  }
})
it.each([false, true])('validates a structured session host (changed: %s)', async (changed) => {
  const tab = makeUnifiedTab({
    id: 'chat',
    entityId: 'session',
    contentType: 'agent-session',
    worktreeId: WORKSPACE,
    groupId: 'group',
    executionHostId: 'runtime:host-a'
  })
  store().setState({
    unifiedTabsByWorktree: { [WORKSPACE]: [tab] },
    groupsByWorktree: {
      [WORKSPACE]: [makeTabGroup({ id: 'group', worktreeId: WORKSPACE, tabOrder: ['chat'] })]
    }
  })
  const click = await alert(
    WORKSPACE,
    structuredAgentSessionPaneKey('chat', 'session'),
    'agent-session'
  )
  if (changed) {
    store().setState({
      unifiedTabsByWorktree: { [WORKSPACE]: [{ ...tab, executionHostId: 'runtime:host-b' }] }
    })
  }
  click()
  expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
  if (changed) {
    expect(store().getState().groupsByWorktree[WORKSPACE][0].activeTabId).not.toBe('chat')
  } else {
    expect(store().getState().groupsByWorktree[WORKSPACE][0].activeTabId).toBe('chat')
  }
})
it.each([undefined, 'runtime:host-a'] as const)(
  'reopens the floating workspace from a browser notification (%s)',
  async (executionHost) => {
    const settings = getDefaultSettings('/tmp')
    settings.notifications.enabled = true
    settings.floatingTerminalEnabled = true
    store().setState({
      settings,
      floatingWorkspacePanelOpen: false,
      tabsByWorktree: {
        [FLOATING_TERMINAL_WORKTREE_ID]: [
          makeTab({
            id: 'terminal',
            worktreeId: FLOATING_TERMINAL_WORKTREE_ID,
            ptyId: 'original'
          })
        ]
      }
    })
    const click = await alert(
      FLOATING_TERMINAL_WORKTREE_ID,
      `terminal:${LEAF}`,
      'terminal',
      executionHost
    )
    click()
    expect(mocks.focus).toHaveBeenCalledWith('terminal', LEAF, FLOATING_TERMINAL_WORKTREE_ID)
    expect(store().getState().activeWorktreeId).toBe(OTHER)
  }
)
it.each(['environment', 'binding', 'host'] as const)(
  'does not focus a stale floating terminal (%s)',
  async (changed) => {
    const workspaceId = FLOATING_TERMINAL_WORKTREE_ID
    const tab = makeTab({ id: 'terminal', worktreeId: workspaceId, ptyId: 'original' })
    const unified = makeUnifiedTab({
      id: 'terminal',
      worktreeId: workspaceId,
      groupId: 'floating-group',
      executionHostId: 'runtime:host-a'
    })
    store().setState({
      tabsByWorktree: { [workspaceId]: [tab] },
      unifiedTabsByWorktree: { [workspaceId]: [unified] }
    })
    const click = await alert(workspaceId, `terminal:${LEAF}`, 'terminal', 'runtime:host-a')
    if (changed === 'environment') {
      mocks.environment.activeEnvironment = { id: 'host-b' }
    } else if (changed === 'host') {
      store().setState({
        unifiedTabsByWorktree: {
          [workspaceId]: [{ ...unified, executionHostId: 'runtime:host-b' }]
        }
      })
    } else {
      store().setState({
        terminalLayoutsByTabId: {
          terminal: { ...makeLayout(), ptyIdsByLeafId: { [LEAF]: 'replacement' } }
        }
      })
    }
    click()
    expect(mocks.focus).not.toHaveBeenCalled()
    expect(store().getState().activeWorktreeId).toBe(OTHER)
  }
)
it('unsubscribes the routing listeners', async () => {
  const click = await alert()
  unsubs.forEach((unsubscribe) => unsubscribe())
  click()
  expect(store().getState().activeWorktreeId).toBe(OTHER)
})
it('does not cross an environment switch', async () => {
  const click = await alert()
  mocks.environment.activeEnvironment = { id: 'host-b' }
  click()
  expect(store().getState().activeWorktreeId).toBe(OTHER)
  expect(mocks.focus).not.toHaveBeenCalled()
})
it.each(['closed', 'rebound'])(
  'reveals only the original workspace for a %s pane',
  async (state) => {
    const click = await alert()
    store().setState({
      tabsByWorktree: {
        [WORKSPACE]:
          state === 'closed'
            ? []
            : [makeTab({ id: 'terminal', worktreeId: WORKSPACE, ptyId: 'new' })]
      },
      terminalLayoutsByTabId: { terminal: { ...makeLayout(), ptyIdsByLeafId: { [LEAF]: 'new' } } }
    })
    click()
    expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
    expect(mocks.focus).not.toHaveBeenCalled()
  }
)
it('does not reveal a workspace removed after delivery', async () => {
  const click = await alert()
  store().setState({
    worktreesByRepo: { repo1: [makeWorktree({ id: OTHER, repoId: 'repo1', path: '/repo1/other' })] }
  })
  click()
  expect(store().getState().activeWorktreeId).toBe(OTHER)
  expect(mocks.focus).not.toHaveBeenCalled()
})
it('continues routing if the browser refuses focus', async () => {
  const click = await alert()
  vi.mocked(window.focus).mockImplementation(() => {
    throw new Error('Focus refused')
  })
  expect(click).not.toThrow()
  expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
})
it('ignores malformed pane keys', async () => {
  const click = await alert(WORKSPACE, 'terminal:invalid')
  click()
  expect(store().getState().activeWorktreeId).toBe(OTHER)
})
it.each(['closed', 'rebound'])('does not select a %s structured session', async (kind) => {
  const tab = makeUnifiedTab({
    id: 'chat',
    entityId: 'session',
    contentType: 'agent-session',
    worktreeId: WORKSPACE,
    groupId: 'group'
  })
  store().setState({
    unifiedTabsByWorktree: { [WORKSPACE]: [tab] },
    groupsByWorktree: {
      [WORKSPACE]: [makeTabGroup({ id: 'group', worktreeId: WORKSPACE, tabOrder: ['chat'] })]
    }
  })
  const click = await alert(
    WORKSPACE,
    structuredAgentSessionPaneKey('chat', 'session'),
    'agent-session'
  )
  store().setState({
    unifiedTabsByWorktree: {
      [WORKSPACE]: kind === 'closed' ? [] : [{ ...tab, entityId: 'different-session' }]
    }
  })
  click()
  expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
  expect(store().getState().groupsByWorktree[WORKSPACE][0].activeTabId).not.toBe('chat')
})
it('selects the structured session with the existing editor listener', async () => {
  const tab = makeUnifiedTab({
    id: 'chat',
    entityId: 'session',
    contentType: 'agent-session',
    worktreeId: WORKSPACE,
    groupId: 'group'
  })
  store().setState({
    unifiedTabsByWorktree: { [WORKSPACE]: [tab] },
    groupsByWorktree: {
      [WORKSPACE]: [makeTabGroup({ id: 'group', worktreeId: WORKSPACE, tabOrder: ['chat'] })]
    }
  })
  const click = await alert(
    WORKSPACE,
    structuredAgentSessionPaneKey('chat', 'session'),
    'agent-session'
  )
  click()
  expect(store().getState().activeWorktreeId).toBe(WORKSPACE)
  expect(store().getState().activeTabTypeByWorktree[WORKSPACE]).toBe('agent-session')
  expect(store().getState().groupsByWorktree[WORKSPACE][0].activeTabId).toBe('chat')
})
