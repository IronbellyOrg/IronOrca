// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { mkdtemp, readFile, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import { invalidateAuthorizedRootsCache } from '../../ipc/worktrees/removal/registered-worktree-roots-cache'
import { OrcaRuntimeService } from '../orca-runtime'
import { partialRuntimeStore } from './test-context/runtime-store-partial-fixture'

let base: string
let notes: string

beforeEach(async () => {
  invalidateAuthorizedRootsCache()
  base = await realpath(await mkdtemp(join(tmpdir(), 'orca-runtime-notes-write-')))
  notes = join(base, 'user-data', 'floating-workspace')
  installFakeAppEnvironment({
    getPath: (name) => (name === 'home' ? join(base, 'home') : join(base, 'user-data'))
  })
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

// A runtime with no repos or workspaces: only the notes-folder selector can name a folder.
function writeNote(folder: string, content: string): Promise<unknown> {
  const runtime = new OrcaRuntimeService(
    partialRuntimeStore({
      getProjectGroups: () => [],
      getFolderWorkspaces: () => [],
      getSettings: () => ({ floatingTerminalCwd: '', floatingTerminalTrustedCwds: [] })
    })
  )
  const args = [undefined, undefined, 'local'] as const
  return runtime.writeFileExplorerFile(`path:${folder}`, 'web-note.md', content, ...args)
}

describe('aidev02 runtime write through the host notes-folder selector', () => {
  it('writes a floating note into this host notes folder, creating the folder', async () => {
    await writeNote(notes, 'web note')
    expect(await readFile(join(notes, 'web-note.md'), 'utf8')).toBe('web note')
  })

  it('refuses a path selector for any other folder and writes nothing', async () => {
    const other = join(base, 'not-the-notes-folder')
    await expect(writeNote(other, 'x')).rejects.toThrow()
    await expect(stat(join(other, 'web-note.md'))).rejects.toThrow()
    await expect(stat(notes)).rejects.toThrow()
  })
})
