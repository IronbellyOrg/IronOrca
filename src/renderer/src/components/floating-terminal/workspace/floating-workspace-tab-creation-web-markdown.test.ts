import { afterEach, describe, expect, it, vi } from 'vitest'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { setWebFloatingRuntimeOwnerResolver } from '../../../lib/workspace/ownership/terminal-worktree-route'
import type { UntitledMarkdownFileInfo } from '../../../lib/editor/file-operations/create-untitled-markdown'
import {
  createUntitledFileInActiveWorkspace,
  type UntitledFileCreationContext
} from '../../../store/slices/editor/opening/untitled-file-creation'
import type { EditorGet } from '../../../store/slices/editor/types/editor-set-get'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const NOTES = '/srv/user-data/floating-workspace'

function setup() {
  const openFile = vi.fn()
  const create = vi.fn(
    async (context: UntitledFileCreationContext): Promise<UntitledMarkdownFileInfo> => ({
      filePath: `${context.worktreePath}/untitled.md`,
      relativePath: 'untitled.md',
      worktreeId: context.worktreeId,
      language: 'markdown',
      isUntitled: true,
      mode: 'edit'
    })
  )
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the floating path reads only these members of the editor state.
  const get = (() => ({
    groupsByWorktree: {},
    activeWorktreeId: null,
    openFile
  })) as unknown as EditorGet
  const createNote = (): Promise<boolean> =>
    createUntitledFileInActiveWorkspace(get, FLOATING_TERMINAL_WORKTREE_ID, create, 'create failed')
  return { openFile, create, createNote }
}

afterEach(() => {
  setWebFloatingRuntimeOwnerResolver(null)
  vi.unstubAllGlobals()
})

describe('floating New Markdown on web (#325)', () => {
  it("creates the note on the paired runtime and opens it as that runtime's file", async () => {
    vi.stubGlobal('window', {
      api: { app: { getFloatingMarkdownDirectory: vi.fn(async () => NOTES) } }
    })
    setWebFloatingRuntimeOwnerResolver(() => 'web-env')
    const s = setup()

    await s.createNote()

    expect(s.create).toHaveBeenCalledWith(
      expect.objectContaining({
        worktreePath: NOTES,
        target: { kind: 'environment', environmentId: 'web-env' }
      })
    )
    expect(s.openFile).toHaveBeenCalledWith(
      expect.objectContaining({
        worktreeId: FLOATING_TERMINAL_WORKTREE_ID,
        runtimeEnvironmentId: 'web-env'
      }),
      expect.objectContaining({ suppressActiveRuntimeFallback: false })
    )
  })

  it('stays local and suppresses the runtime fallback on Electron', async () => {
    vi.stubGlobal('window', {
      api: { app: { getFloatingMarkdownDirectory: vi.fn(async () => '/home/me/notes') } }
    })
    const s = setup()

    await s.createNote()

    expect(s.create).toHaveBeenCalledWith(expect.objectContaining({ target: { kind: 'local' } }))
    const [file, options] = s.openFile.mock.calls[0]!
    expect(file).not.toHaveProperty('runtimeEnvironmentId')
    expect(options).toMatchObject({ suppressActiveRuntimeFallback: true })
  })
})
