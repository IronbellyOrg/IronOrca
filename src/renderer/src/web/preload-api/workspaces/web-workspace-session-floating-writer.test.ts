import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PreloadApi } from '../../../../../preload/api-types'
import { getDefaultWorkspaceSession } from '../../../../../shared/orca-profiles/constants'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import type {
  WorkspaceSessionPatch,
  WorkspaceSessionState
} from '../../../../../shared/workspace-session/workspace-session-state-types'
import { installBrowserGlobals } from '../../testing/web-preload-api-test-harness'

const FLOATING = FLOATING_TERMINAL_WORKTREE_ID
const FLOATING_KEY = 'orca.web.floatingWorkspaceLayout.v1'
const HOST_STATE = { repos: [], worktreesByRepo: {} }

function terminal(id: string) {
  return {
    id,
    ptyId: `remote:web-old@@${id}`,
    worktreeId: FLOATING,
    title: id,
    customTitle: null,
    color: null,
    sortOrder: 0,
    createdAt: 1
  }
}

const note = {
  filePath: '/srv/floating-workspace/note.md',
  relativePath: 'note.md',
  worktreeId: FLOATING,
  language: 'markdown',
  runtimeEnvironmentId: 'web-env-1'
}

function layout(tabIds: string[], files: object[]): WorkspaceSessionPatch {
  const patch = {
    tabsByWorktree: tabIds.length ? { [FLOATING]: tabIds.map(terminal) } : {},
    terminalLayoutsByTabId: {},
    openFilesByWorktree: files.length ? { [FLOATING]: files } : {}
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the literals carry only the fields the sanitizer reads, not full TerminalTab/PersistedOpenFile.
  return patch as WorkspaceSessionPatch
}

async function setup() {
  const { storage } = installBrowserGlobals('Linux')
  const writer =
    await import('../../../lib/workspace/persistence/workspace-session-host-persistence')
  const { createWebWorkspaceSessionApi } = await import('./web-workspace-session-api')
  const { createWebAppApi } = await import('../app/web-app-api')
  const session = createWebWorkspaceSessionApi().session
  const app = createWebAppApi().app
  if (!session || !app) {
    throw new Error('web preload api is missing session or app')
  }
  return { storage, writer, session, app: app satisfies PreloadApi['app'] }
}

const floatingIds = (state: WorkspaceSessionState) =>
  state.tabsByWorktree[FLOATING]?.map((tab) => tab.id)

describe('the web session writer keeps floating tabs across a reload', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('restores the tab and the note a main-owned save strips from the session patch', async () => {
    const { storage, writer, session } = await setup()

    await writer.patchWorkspaceSessionByHost(session, layout(['floating-term'], [note]), HOST_STATE)
      .written

    const restored = await session.get()
    expect(floatingIds(restored)).toEqual(['floating-term'])
    expect(restored.tabsByWorktree[FLOATING]?.[0]?.ptyId).toBeNull()
    expect(restored.openFilesByWorktree?.[FLOATING]?.map((file) => file.relativePath)).toEqual([
      'note.md'
    ])
    expect(storage.getItem(FLOATING_KEY) ?? '').not.toContain('remote:web-old')
  })

  it('does not bring a closed tab back', async () => {
    const { storage, writer, session } = await setup()
    await writer.patchWorkspaceSessionByHost(session, layout(['floating-term'], [note]), HOST_STATE)
      .written
    expect(storage.getItem(FLOATING_KEY) ?? '').toContain('floating-term')

    await writer.patchWorkspaceSessionByHost(session, layout([], []), HOST_STATE).written

    const restored = await session.get()
    expect(floatingIds(restored)).toBeUndefined()
    expect(restored.openFilesByWorktree?.[FLOATING]).toBeUndefined()
  })

  it('saves the tabs a page unload snapshot carries when no patch ran for them', async () => {
    const { writer, session, app } = await setup()
    await writer.patchWorkspaceSessionByHost(session, layout(['floating-term'], []), HOST_STATE)
      .written

    const payload: WorkspaceSessionState = {
      ...getDefaultWorkspaceSession(),
      ...layout(['floating-term', 'unload-term'], [])
    }
    const { snapshots } = writer.buildWorkspaceSessionHostSnapshots(payload, HOST_STATE)
    app.stageBeforeUnloadSync({ sessions: snapshots, ui: {} })

    expect(floatingIds(await session.get())).toEqual(['floating-term', 'unload-term'])
  })
})
