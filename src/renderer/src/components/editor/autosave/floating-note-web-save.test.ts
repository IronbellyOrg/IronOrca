// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type * as RuntimeFileMutationRpc from '@/runtime/files/mutations/runtime-file-mutation-rpc'
import { setWebFloatingRuntimeOwnerResolver } from '@/lib/workspace/ownership/terminal-worktree-route'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { attachEditorAutosaveController } from './editor-autosave-controller'
import { requestEditorFileSave } from './editor-autosave'

const NOTES = '/home/coder/.config/orca/floating-workspace'
const calls = vi.hoisted(() => {
  const mutations: { target: unknown; method: string; params: unknown }[] = []
  return { mutations }
})

// Only the wire is replaced: everything from the editor save queue down to the RPC call is real.
vi.mock('@/runtime/files/mutations/runtime-file-mutation-rpc', async (importOriginal) => ({
  ...(await importOriginal<typeof RuntimeFileMutationRpc>()),
  // Why: an editor save is a guarded write upstream; a current host advertises the capability.
  callRuntimeFileMutationWithCapabilities: vi.fn(
    async (
      target: unknown,
      method: string,
      plan: (capabilities: readonly string[]) => Promise<{ method?: string; params?: unknown }>
    ) => {
      const planned = await plan([
        'files.write.disk-precondition.v1',
        'files.write.identical-noop.v1'
      ])
      calls.mutations.push({ target, method: planned.method ?? method, params: planned.params })
      return { ok: true }
    }
  ),
  callRuntimeFileMutation: vi.fn(async (target: unknown, method: string, params: unknown) => {
    calls.mutations.push({ target, method, params })
  })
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

function openWebFloatingNote(): string {
  useAppStore.setState(useAppStore.getInitialState(), true)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: seeds only the store slices the editor save path reads.
  useAppStore.setState({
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
  // The same shape the floating New Markdown Note action opens on web.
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

describe('saving a floating workspace note on web (#325)', () => {
  let detach: (() => void) | null = null

  beforeEach(() => {
    calls.mutations.length = 0
    setWebFloatingRuntimeOwnerResolver(() => 'web-env')
    vi.stubGlobal('api', { runtime: { call: layoutApplyCall } })
  })

  afterEach(() => {
    detach?.()
    detach = null
    setWebFloatingRuntimeOwnerResolver(null)
    vi.unstubAllGlobals()
  })

  it('writes the note on the paired runtime (was: "Failed to save file")', async () => {
    const id = openWebFloatingNote()
    detach = attachEditorAutosaveController(useAppStore)
    // Why: upstream saves write only against the disk version the tab last loaded.
    useAppStore.getState().setLastKnownDiskSignature(id, 'disk-v1')
    useAppStore.getState().setEditorDraft(id, 'saved from the popout')
    useAppStore.getState().markFileDirty(id, true)

    await requestEditorFileSave({ fileId: id })

    expect(calls.mutations).toEqual([
      {
        target: expect.objectContaining({ kind: 'environment' }),
        method: 'files.writeIfUnchanged',
        params: expect.objectContaining({
          // The host's notes folder, addressed by its own `path:` selector (floating-notes-file-root).
          worktree: `path:${NOTES}`,
          relativePath: 'untitled.md',
          content: 'saved from the popout'
        })
      }
    ])
  })
})
