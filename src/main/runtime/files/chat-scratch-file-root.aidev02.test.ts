// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import type { RuntimeStore } from '../construction/runtime-store-contract'
import { invalidateAuthorizedRootsCache } from '../../ipc/worktrees/removal/registered-worktree-roots-cache'
import { resolveRuntimeAuthorizedPath } from './chat-scratch-file-root'

let base: string
let notes: string
let userData: string

// No trusted floating cwd at all: only the app-owned notes folder may add a root.
function storeWithoutTrustedFloatingCwd(): RuntimeStore {
  const settings = {
    workspaceDir: '',
    nestWorkspaces: false,
    floatingTerminalCwd: '',
    floatingTerminalTrustedCwds: []
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: authorization reads only these members.
  return {
    getRepos: () => [],
    getProjectGroups: () => [],
    getFolderWorkspaces: () => [],
    getSettings: () => settings
  } as unknown as RuntimeStore
}

beforeEach(async () => {
  invalidateAuthorizedRootsCache()
  base = await realpath(await mkdtemp(join(tmpdir(), 'orca-runtime-floating-notes-')))
  userData = join(base, 'user-data')
  notes = join(userData, 'floating-workspace')
  await mkdir(notes, { recursive: true })
  await writeFile(join(notes, 'note.md'), 'x')
  await writeFile(join(userData, 'settings.json'), 'x')
  installFakeAppEnvironment({
    getPath: (name) => (name === 'home' ? join(base, 'home') : userData)
  })
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('aidev02 runtime file authorization for the default floating notes folder', () => {
  it('authorizes a file in the default floating notes folder without any trusted cwd', async () => {
    await expect(
      resolveRuntimeAuthorizedPath(join(notes, 'note.md'), storeWithoutTrustedFloatingCwd())
    ).resolves.toBe(join(notes, 'note.md'))
  })

  it('does not widen to the user-data folder that holds the notes folder', async () => {
    const outside = join(userData, 'settings.json')
    await expect(
      resolveRuntimeAuthorizedPath(outside, storeWithoutTrustedFloatingCwd())
    ).rejects.toThrow(/outside allowed directories/)
  })
})
