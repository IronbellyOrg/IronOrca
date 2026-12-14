// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import { resolveFloatingNotesSelectorFolder } from './floating-notes-file-root'

let base: string
let notes: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'orca-floating-notes-root-')))
  notes = join(base, 'user-data', 'floating-workspace')
  installFakeAppEnvironment({
    getPath: (name) => (name === 'home' ? join(base, 'home') : join(base, 'user-data'))
  })
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('floating notes selector folder', () => {
  it('answers this host notes folder and creates it', async () => {
    await expect(resolveFloatingNotesSelectorFolder(`path:${notes}`)).resolves.toBe(notes)
    expect((await stat(notes)).isDirectory()).toBe(true)
  })

  it('refuses every other path selector without creating anything', async () => {
    for (const selector of [
      `path:${join(base, 'not-the-notes-folder')}`,
      `path:${notes}-other`,
      `path:${join(notes, 'nested')}`,
      'path:'
    ]) {
      await expect(resolveFloatingNotesSelectorFolder(selector)).resolves.toBeNull()
    }
    await expect(stat(notes)).rejects.toThrow()
  })

  it('leaves the floating terminal sentinel and other selector kinds to the general resolver', async () => {
    for (const selector of [
      FLOATING_TERMINAL_WORKTREE_ID,
      `id:${FLOATING_TERMINAL_WORKTREE_ID}`,
      notes,
      `branch:${notes}`
    ]) {
      await expect(resolveFloatingNotesSelectorFolder(selector)).resolves.toBeNull()
    }
    await expect(stat(notes)).rejects.toThrow()
  })
})
