import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isForkFilePath } from './fork-file-paths.mjs'
import { isWorkflowPath, readWorkflowFacts } from './workflow-reader.mjs'

const SCHEMA = 'ironorca-inherited-file-baseline/1'
const USAGE = 'Usage: generate-inherited-file-baseline.mjs --basis <commit> [--out <file>]'

const PRINT_WIDTH = 100

export class ConfigError extends Error {}

function isPrimitive(value) {
  return value === null || typeof value !== 'object'
}

// Prints JSON as oxfmt keeps it (objects expanded, short primitive arrays on one line) so the committed file passes the format check.
export function printJson(value, indent = 0, lead = 0, trailing = 0) {
  if (isPrimitive(value)) {
    return JSON.stringify(value)
  }
  const pad = '  '.repeat(indent)
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '[]'
    }
    if (value.every(isPrimitive)) {
      const oneLine = `[${value.map((item) => JSON.stringify(item)).join(', ')}]`
      if (pad.length + lead + oneLine.length + trailing <= PRINT_WIDTH) {
        return oneLine
      }
    }
    const items = value.map(
      (item, index) => `${pad}  ${printJson(item, indent + 1, 0, index < value.length - 1 ? 1 : 0)}`
    )
    return `[\n${items.join(',\n')}\n${pad}]`
  }
  const keys = Object.keys(value)
  if (keys.length === 0) {
    return '{}'
  }
  const lines = keys.map((key, index) => {
    const prefix = `${JSON.stringify(key)}: `
    const rest = printJson(value[key], indent + 1, prefix.length, index < keys.length - 1 ? 1 : 0)
    return `${pad}  ${prefix}${rest}`
  })
  return `{\n${lines.join(',\n')}\n${pad}}`
}

function git(args, encoding = 'utf8', cwd = process.cwd()) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding,
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 256 * 1024 * 1024
    })
  } catch (error) {
    throw new ConfigError(`git ${args[0]} failed: ${String(error.stderr ?? error.message).trim()}`)
  }
}

function parseArguments(argv) {
  const options = { basis: null, out: null }
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index]
    const value = argv[index + 1]
    if ((flag !== '--basis' && flag !== '--out') || value === undefined || value.startsWith('-')) {
      throw new ConfigError(`Unknown or incomplete option "${flag}". ${USAGE}`)
    }
    options[flag.slice(2)] = value
    index += 1
  }
  if (!options.basis) {
    throw new ConfigError(`--basis <commit> is required; there is no default. ${USAGE}`)
  }
  return options
}

function readTreeEntries(commit, cwd) {
  // Git paths are arbitrary bytes; latin1 round-trips them, as in .github/scripts/check-root-directory-entries.mjs.
  const stdout = git(['ls-tree', '-r', '-z', '--full-tree', commit, '--', '.github'], 'latin1', cwd)
  return stdout
    .split('\0')
    .filter(Boolean)
    .map((record) => {
      const tab = record.indexOf('\t')
      const [mode, , blob] = record.slice(0, tab).split(' ')
      return { path: record.slice(tab + 1), mode, blob }
    })
}

// Reads git objects only, never the working tree, so an uncommitted edit cannot change the result.
export function generateBaseline(basis, parseYaml, cwd = process.cwd()) {
  const commit = git(['rev-parse', '--verify', `${basis}^{commit}`], 'utf8', cwd).trim()
  const entries = readTreeEntries(commit, cwd)
    .filter((entry) => !isForkFilePath(entry.path))
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
    .map(({ path, mode, blob }) => {
      const row = { path, mode, blob }
      if (isWorkflowPath(path)) {
        row.workflow = readWorkflowFacts(git(['cat-file', 'blob', blob], 'utf8', cwd), parseYaml)
      }
      return row
    })
  return {
    schema: SCHEMA,
    basis: {
      commit,
      fileCount: entries.length,
      workflowCount: entries.filter((entry) => entry.workflow).length
    },
    entries
  }
}

function run(argv) {
  try {
    const { basis, out } = parseArguments(argv)
    git(['rev-parse', '--is-inside-work-tree'])
    const parseYaml = globalThis.Bun?.YAML?.parse
    if (!parseYaml) {
      throw new ConfigError(
        'Run the baseline generator with the pinned Bun runtime (Bun.YAML is missing).'
      )
    }
    const text = `${printJson(generateBaseline(basis, parseYaml))}\n`
    if (out) {
      writeFileSync(out, text)
    } else {
      process.stdout.write(text)
    }
    return 0
  } catch (error) {
    if (!(error instanceof ConfigError)) {
      throw error
    }
    console.error(error.message)
    return 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.argv.slice(2))
}
