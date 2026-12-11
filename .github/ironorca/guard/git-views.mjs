import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const SCAN_ROOTS = ['.github', 'config/scripts']

export class ConfigError extends Error {}

export function git(context, args, { input, encoding = 'utf8' } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: context.cwd,
      input,
      encoding,
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      maxBuffer: 256 * 1024 * 1024
    })
  } catch (error) {
    throw new ConfigError(`git ${args[0]} failed: ${String(error.stderr ?? error.message).trim()}`)
  }
}

// A view hides whether files come from a git ref or the work tree: paths maps a path to its blob id.
export function readGitRefView(context, ref) {
  const commit = git(context, ['rev-parse', '--verify', `${ref}^{commit}`]).trim()
  // Git paths are arbitrary bytes; latin1 round-trips them, as in .github/scripts/check-root-directory-entries.mjs.
  const listing = git(
    context,
    ['ls-tree', '-r', '-z', '--full-tree', commit, '--', ...SCAN_ROOTS],
    { encoding: 'latin1' }
  )
  const paths = new Map()
  for (const record of listing.split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t')
    paths.set(record.slice(tab + 1), record.slice(0, tab).split(' ')[2])
  }
  return {
    label: `ref ${ref}`,
    paths,
    read: (path) => (paths.has(path) ? git(context, ['cat-file', 'blob', paths.get(path)]) : null)
  }
}

export function readWorkTreeView(context) {
  const listed = git(
    context,
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SCAN_ROOTS],
    { encoding: 'latin1' }
  )
  const onDisk = (path) =>
    join(
      context.cwd,
      ...path.split('/').map((part) => Buffer.from(part, 'latin1').toString('utf8'))
    )
  // A listed path missing from the work tree is a deleted file: it is left out, never a crash.
  const present = [...new Set(listed.split('\0').filter(Boolean))].filter((path) => {
    try {
      lstatSync(onDisk(path))
      return true
    } catch {
      return false
    }
  })
  const hashes =
    present.length === 0
      ? []
      : git(context, ['hash-object', '--stdin-paths'], {
          input: present.map((path) => onDisk(path)).join('\n')
        })
          .trim()
          .split('\n')
  const paths = new Map(present.map((path, index) => [path, hashes[index]]))
  return {
    label: 'the work tree',
    paths,
    read: (path) => (paths.has(path) ? readFileSync(onDisk(path), 'utf8') : null)
  }
}
