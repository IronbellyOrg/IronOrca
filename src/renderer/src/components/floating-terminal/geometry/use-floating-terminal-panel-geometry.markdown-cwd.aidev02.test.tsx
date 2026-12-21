// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { setWebFloatingRuntimeOwnerResolver } from '@/lib/workspace/ownership/terminal-worktree-route'
import type { UntitledMarkdownFileInfo } from '@/lib/editor/file-operations/create-untitled-markdown'
import {
  createUntitledFileInActiveWorkspace,
  type UntitledFileCreationContext
} from '@/store/slices/editor/opening/untitled-file-creation'
import type { EditorGet } from '@/store/slices/editor/types/editor-set-get'

const toastError = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({ toast: { error: toastError } }))
vi.mock('@/i18n/i18n', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  translate: (key: string) => key
}))

const getFloatingMarkdownDirectory = vi.fn<() => Promise<string>>()
const openFile = vi.fn()
const create =
  vi.fn<(context: UntitledFileCreationContext) => Promise<UntitledMarkdownFileInfo | null>>()

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the floating path reads only these members of the editor state.
const get = (() => ({
  groupsByWorktree: {},
  activeWorktreeId: null,
  openFile
})) as unknown as EditorGet

function createFloatingNote(): Promise<boolean> {
  return createUntitledFileInActiveWorkspace(
    get,
    FLOATING_TERMINAL_WORKTREE_ID,
    create,
    'create failed'
  )
}

describe('aidev02 floating markdown directory resolution', () => {
  beforeEach(() => {
    getFloatingMarkdownDirectory.mockReset()
    openFile.mockReset()
    toastError.mockReset()
    create.mockReset().mockImplementation(async (context) => ({
      filePath: `${context.worktreePath}/untitled.md`,
      relativePath: 'untitled.md',
      worktreeId: context.worktreeId,
      language: 'markdown',
      isUntitled: true,
      mode: 'edit'
    }))
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the floating path calls only window.api.app.getFloatingMarkdownDirectory.
    ;(window as unknown as { api: unknown }).api = { app: { getFloatingMarkdownDirectory } }
  })

  afterEach(() => {
    setWebFloatingRuntimeOwnerResolver(null)
  })

  it('resolves the markdown directory again once the runtime environment is known', async () => {
    getFloatingMarkdownDirectory.mockResolvedValueOnce('').mockResolvedValueOnce('/srv/notes')

    await expect(createFloatingNote()).resolves.toBe(false)
    expect(create).not.toHaveBeenCalled()

    setWebFloatingRuntimeOwnerResolver(() => 'env-1')
    await expect(createFloatingNote()).resolves.toBe(true)

    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        worktreePath: '/srv/notes',
        target: { kind: 'environment', environmentId: 'env-1' }
      })
    )
    expect(getFloatingMarkdownDirectory).toHaveBeenCalledTimes(2)
  })

  it('asks for the directory on every create instead of reusing an earlier answer', async () => {
    getFloatingMarkdownDirectory.mockResolvedValueOnce('/srv/a').mockResolvedValueOnce('/srv/b')

    await createFloatingNote()
    await createFloatingNote()

    expect(create.mock.calls.map(([context]) => context.worktreePath)).toEqual(['/srv/a', '/srv/b'])
  })

  it('says the notes directory is not available yet instead of doing nothing', async () => {
    getFloatingMarkdownDirectory.mockResolvedValue('')

    await expect(createFloatingNote()).resolves.toBe(false)

    expect(toastError).toHaveBeenCalledTimes(1)
    expect(toastError).toHaveBeenCalledWith(
      'auto.components.floating.terminal.FloatingTerminalPanel.notes-directory-unavailable'
    )
    expect(openFile).not.toHaveBeenCalled()
  })

  it('turns a failed directory lookup into an error toast, not an unhandled rejection', async () => {
    getFloatingMarkdownDirectory.mockRejectedValue(new Error('boom'))

    await expect(createFloatingNote()).resolves.toBe(false)

    expect(toastError).toHaveBeenCalledTimes(1)
    expect(create).not.toHaveBeenCalled()
  })
})
