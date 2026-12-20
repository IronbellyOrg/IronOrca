// @vitest-environment happy-dom

import { render, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type * as RuntimeFileMutationRpc from '@/runtime/files/mutations/runtime-file-mutation-rpc'
import { setWebFloatingRuntimeOwnerResolver } from '@/lib/workspace/ownership/terminal-worktree-route'
import { requestEditorFileSave } from '@/components/editor/autosave/editor-autosave'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import { AppBackgroundServices } from './AppBackgroundServices'

const NOTES = '/home/coder/.config/orca/floating-workspace'
const calls = vi.hoisted(() => {
  const writes: { method: string; params: unknown }[] = []
  return { writes }
})

// Only the wire is replaced: the background services, save controller, save queue and file client are real.
vi.mock('@/runtime/files/mutations/runtime-file-mutation-rpc', async (importOriginal) => ({
  ...(await importOriginal<typeof RuntimeFileMutationRpc>()),
  // Why: an editor save is a guarded write upstream; a current host advertises the capability.
  callRuntimeFileMutationWithCapabilities: vi.fn(
    async (
      _target: unknown,
      method: string,
      plan: (capabilities: readonly string[]) => Promise<{ method?: string; params?: unknown }>
    ) => {
      const planned = await plan([
        'files.write.disk-precondition.v1',
        'files.write.identical-noop.v1'
      ])
      calls.writes.push({ method: planned.method ?? method, params: planned.params })
      return { ok: true }
    }
  ),
  callRuntimeFileMutation: vi.fn(async (_target: unknown, method: string, params: unknown) => {
    calls.writes.push({ method, params })
  })
}))

// Only the save controller (EditorAutosaveController) is real. The other children of the root each need their own host API and
// store state and none of them takes part in a save, so each renders nothing here.
const renderNothing = vi.hoisted(() => () => null)
vi.mock('../lib/agent-session/hibernation/AgentHibernationGate', () => ({
  AgentHibernationGate: renderNothing
}))
vi.mock('../lib/agent-session/history/title-sync/AiVaultTabTitleSyncGate', () => ({
  AiVaultTabTitleSyncGate: renderNothing
}))
vi.mock('../lib/agent-session/history/session-names/TerminalSessionNameSyncGate', () => ({
  TerminalSessionNameSyncGate: renderNothing
}))
vi.mock('../components/ports/WorkspacePortScanner', () => ({ WorkspacePortScanner: renderNothing }))
vi.mock('../components/sidebar/worktree-list/listing/SavedHostScopeWidenGate', () => ({
  SavedHostScopeWidenGate: renderNothing
}))
vi.mock('../hooks/MacosTccPromptNoticeHost', () => ({ MacosTccPromptNoticeHost: renderNothing }))
vi.mock(
  '../components/browser-pane/remote-host-control/RemoteHostBrowserControlNoticeHost',
  () => ({
    RemoteHostBrowserControlNoticeHost: renderNothing
  })
)
vi.mock('./ActiveWorkspaceSyncGate', () => ({ ActiveWorkspaceSyncGate: renderNothing }))
vi.mock(
  '../components/native-chat/session/attention/StructuredAgentSessionAttentionBridge',
  () => ({
    StructuredAgentSessionAttentionBridge: renderNothing
  })
)
vi.mock('../components/native-chat/session/status/StructuredAgentSessionStatusBridge', () => ({
  StructuredAgentSessionStatusBridge: renderNothing
}))
vi.mock(
  '../components/native-chat/media/visuals/NativeChatVisualGuestThemePublisher',
  async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    NativeChatVisualGuestThemePublisher: renderNothing
  })
)
vi.mock('../components/mobile/paired-mobile-devices', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePairedMobileDevices: () => ({ hasPairedDevice: false })
}))
vi.mock('../components/bots/use-bot-slack-icons', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useBotSlackIcons: () => undefined
}))

// v1.4.312 opens every editor tab through main's `layout.apply` (handler:
// src/main/runtime/rpc/methods/workspace-layout/workspace-layout.ts:238). For a new editor tab main
// answers `{ ok: true, result: { tabId } }` (workspace-layout-content-commands.ts:95-96) plus the
// frame position (layout-write-method.ts:41-45). Any other runtime call is refused.
async function layoutApplyCall(request: {
  method: string
  params?: { command?: { type?: string; tabId?: string } }
}): Promise<unknown> {
  const command = request.params?.command
  if (request.method !== 'layout.apply' || command?.type !== 'openEditorTab' || !command.tabId) {
    throw new Error(`unexpected runtime call: ${request.method}`)
  }
  return {
    id: 'layout-apply',
    ok: true,
    result: { ok: true, result: { tabId: command.tabId }, frameSeq: 1 },
    _meta: { runtimeId: 'local' }
  }
}

function seedNoProjectOpen(): string {
  useAppStore.setState(useAppStore.getInitialState(), true)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: seeds only the store slices the editor save path reads.
  useAppStore.setState({
    // A fresh Orca Web workspace: no project, so the terminal workbench never mounts.
    activeWorktreeId: null,
    settings: { editorAutoSave: false, activeRuntimeEnvironmentId: null },
    repos: [],
    worktreesByRepo: {},
    detectedWorktreesByRepo: {},
    runtimeEnvironments: [],
    runtimeEnvironmentCatalogHydrated: false,
    removedRuntimeEnvironmentIds: new Set(),
    sshConnectionStates: new Map(),
    sshStateByEnvironment: new Map()
  } as unknown as Partial<AppState>)
  const id = useAppStore.getState().openFile(
    {
      filePath: `${NOTES}/untitled.md`,
      relativePath: 'untitled.md',
      worktreeId: FLOATING_TERMINAL_WORKTREE_ID,
      runtimeEnvironmentId: 'web-env',
      language: 'markdown',
      isUntitled: true,
      mode: 'edit'
    },
    { preview: false, suppressActiveRuntimeFallback: false }
  )
  // Why: openFile returns a promise only while a local file's identity is verified (#56816).
  if (typeof id !== 'string') {
    throw new Error('the floating note did not open synchronously')
  }
  return id
}

describe('editor save with no project open (#325)', () => {
  beforeEach(() => {
    calls.writes.length = 0
    setWebFloatingRuntimeOwnerResolver(() => 'web-env')
    // The host API the root and the store read while mounting; nothing in it takes part in the save.
    vi.stubGlobal('api', {
      fs: { onFsChanged: () => () => {} },
      gh: {},
      runtime: { call: layoutApplyCall }
    })
  })

  afterEach(() => {
    cleanup()
    setWebFloatingRuntimeOwnerResolver(null)
    vi.unstubAllGlobals()
  })

  it('the always-mounted root handles a floating note save (was: no save controller)', async () => {
    const id = seedNoProjectOpen()
    // App renders AppBackgroundServices unconditionally, beside the workspace shell.
    render(<AppBackgroundServices />)
    // Why: upstream saves write only against the disk version the tab last loaded.
    useAppStore.getState().setLastKnownDiskSignature(id, 'disk-v1')
    useAppStore.getState().setEditorDraft(id, 'saved from the popout')
    useAppStore.getState().markFileDirty(id, true)

    await requestEditorFileSave({ fileId: id })

    expect(calls.writes).toEqual([
      {
        method: 'files.writeIfUnchanged',
        params: expect.objectContaining({
          relativePath: 'untitled.md',
          content: 'saved from the popout'
        })
      }
    ])
  })
})
