import { constants as fsConstants } from 'node:fs'
import { access, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import type { Dirent } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
<<<<<<< HEAD:src/main/runtime/runtime-server-environment-commands.ts
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../shared/constants'
import type { DirEntry, FilesystemPathFlavor } from '../../shared/filesystem-entry-types'
import { sortDirEntries } from '../../shared/file-name-sort'
import { probeGitAvailability } from '../git/git-availability'
import { gitExecFileAsync } from '../git/runner'
import { isServerDriveListRequest, listWindowsDrives } from './windows-drive-listing'
=======
import type { DirEntry } from '../../../../shared/file-listing/directory-entry'
import type { FilesystemPathFlavor } from '../../../../shared/file-access/filesystem-path-flavor'
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/main/runtime/files/server-browse/runtime-server-environment-commands.ts

export function resolveServerBrowsePath(pathValue: string): string {
  const trimmed = pathValue.trim() || '~'
  if (trimmed.includes('\0')) {
    throw new Error('Path cannot contain null bytes')
  }
  if (trimmed === '~') {
    return homedir()
  }
  if (/^~[\\/]/.test(trimmed)) {
    return resolve(homedir(), trimmed.slice(2))
  }
  if (isAbsolute(trimmed)) {
    return resolve(trimmed)
  }
  return resolve(homedir(), trimmed)
}

// Follow symlinked directories; Dirent alone reports false. Broken/looped links remain files (ENOENT/ELOOP).
async function isBrowseEntryDirectory(dirPath: string, entry: Dirent): Promise<boolean> {
  if (entry.isDirectory()) {
    return true
  }
  if (!entry.isSymbolicLink()) {
    return false
  }
  try {
    return (await stat(join(dirPath, entry.name))).isDirectory()
  } catch {
    return false
  }
}

/** True only for the floating-terminal sentinel in the two forms a client may send (bare id, or the `id:` selector the web transport sends). */
export function isFloatingTerminalSelector(selector: string | undefined): boolean {
  return (
    selector === FLOATING_TERMINAL_WORKTREE_ID || selector === `id:${FLOATING_TERMINAL_WORKTREE_ID}`
  )
}

/**
 * Absolute, existing, readable directory for a floating terminal to start in, or undefined.
 * Why this expands here: the launch path joins any non-absolute cwd onto the server home
 * (resolveTerminalStartupCwd), so a raw `~/workspaces` would become `<home>/~/workspaces`.
 * Undefined means "keep the default" (the server home), never an error.
 */
export async function resolveFloatingLaunchCwd(
  requested: string | undefined
): Promise<string | undefined> {
  if (typeof requested !== 'string' || requested.trim() === '') {
    return undefined
  }
  try {
    const dirPath = resolveServerBrowsePath(requested)
    if (!(await stat(dirPath)).isDirectory()) {
      return undefined
    }
    await access(dirPath, fsConstants.R_OK | fsConstants.X_OK)
    return dirPath
  } catch {
    return undefined
  }
}

export class RuntimeServerEnvironmentCommands {
  async browseDirectory(
    pathValue: string,
    options: { markGitRepos?: boolean } = {}
  ): Promise<{
    resolvedPath: string
    entries: (DirEntry & { isGitRepo?: true })[]
    pathFlavor: FilesystemPathFlavor
    isGitRepo?: boolean
  }> {
    const { isServerDriveListRequest, listWindowsDrives } = await import('./windows-drive-listing')
    if (isServerDriveListRequest(pathValue)) {
      return listWindowsDrives()
    }
    const dirPath = resolveServerBrowsePath(pathValue)
    const dirStat = await stat(dirPath)
    if (!dirStat.isDirectory()) {
      throw new Error(`${dirPath} is not a directory`)
    }
    const entries = await readdir(dirPath, { withFileTypes: true })
    const mapped = await Promise.all(
      entries
        .filter((entry) => entry.name !== '.' && entry.name !== '..')
        .map(async (entry) => ({
          name: entry.name,
          isDirectory: await isBrowseEntryDirectory(dirPath, entry),
          isSymlink: entry.isSymbolicLink()
        }))
    )
    const { sortDirEntries } = await import('../../../../shared/file-listing/file-name-sort')
    sortDirEntries(mapped)
    const pathFlavor = process.platform === 'win32' ? 'win32' : 'posix'
    if (!options.markGitRepos) {
      return { resolvedPath: dirPath, entries: mapped, pathFlavor }
    }
    // Opt-in: the phone's Add project browser badges repos; other browsers skip the extra stats.
    const { hasGitMarker, markGitRepoEntries } = await import('./browse-git-repo-marker')
    const [marked, isGitRepo] = await Promise.all([
      markGitRepoEntries(dirPath, mapped),
      hasGitMarker(dirPath)
    ])
    return { resolvedPath: dirPath, entries: marked, pathFlavor, isGitRepo }
  }

  async isGitAvailable(): Promise<boolean> {
    const [{ probeGitAvailability }, { gitExecFileAsync }] = await Promise.all([
      import('../../../git/command-runner/host-routing/git-availability'),
      import('../../../git/command-runner/git-exec-file')
    ])
    return probeGitAvailability(gitExecFileAsync, { cwd: process.cwd(), timeout: 3000 })
  }
}
