import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect } from 'vitest'
import { parse, stringify } from 'yaml'
import { runProcessSync } from '@orca/process-host'
import { runGuard } from '../check-fork-boundary.mjs'
import { isForkFilePath } from '../fork-file-paths.mjs'
import { generateBaseline, printJson } from '../generate-inherited-file-baseline.mjs'

export const FORK_WORKFLOW = '.github/workflows/ironorca-guards.yml'
export const REGISTER = '.github/ironorca/register.yml'
export const BASELINE = '.github/ironorca/guard/inherited-file-baseline.json'
export const CLEANUP = '.github/workflows/ci-closed-pr-caches.yml'

export const GUARD_WORKFLOW = `name: Fork guards
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]
  push:
    branches: [aidev02]
concurrency:
  group: ironorca-guards-\${{ github.event.pull_request.number || github.sha }}
  cancel-in-progress: true
jobs:
  guard:
    if: github.event_name != 'pull_request' || github.event.pull_request.draft != true
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - run: echo ok
`

export const INHERITED = {
  '.github/CODEOWNERS': '* @someone\n',
  '.github/dependabot.yml': 'version: 2\n',
  '.github/workflows/pr.yml':
    'name: PR\non: pull_request\njobs:\n  verify:\n    runs-on: ubuntu-24.04\n    steps: []\n',
  [CLEANUP]:
    'name: Cleanup\non: pull_request_target\njobs:\n  clean:\n    runs-on: ubuntu-24.04\n    steps: []\n'
}

let template
let scratch

// Same as git() but keeps the output byte for byte (a blob read must not lose its final newline).
function gitRaw(directory, ...args) {
  const result = runProcessSync({
    program: 'git',
    args: [
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.invalid',
      '-c',
      'commit.gpgsign=false',
      ...args
    ],
    cwd: directory
  })
  expect(result.code, result.stderr).toBe(0)
  return result.stdout
}

export function git(directory, ...args) {
  return gitRaw(directory, ...args).trim()
}

export function write(directory, file, text) {
  mkdirSync(path.dirname(path.join(directory, file)), { recursive: true })
  writeFileSync(path.join(directory, file), text)
}

export function blobOf(directory, text) {
  write(directory, '.blob-probe', text)
  const blob = git(directory, 'hash-object', '.blob-probe')
  rmSync(path.join(directory, '.blob-probe'))
  return blob
}

export const UPSTREAM_TAGS = ['v9.9.0', 'v9.8.0', 'v9.9.1', 'v9.9.3', 'v9.9.2']
export const privateRef = (tag) => `refs/ironorca/upstream/${tag}`

// The template is a repository whose inherited files equal the stand-in tag v9.9.0, with every stand-in tag fetched into its private ref.
export function buildTemplate(directory, upstreamDirectory) {
  git(directory, 'init', '--quiet')
  for (const tag of UPSTREAM_TAGS) {
    fetchTag(directory, tag, upstreamDirectory)
  }
  for (const [file, text] of Object.entries(INHERITED)) {
    write(directory, file, text)
  }
  write(directory, FORK_WORKFLOW, GUARD_WORKFLOW)
  write(directory, '.github/ironorca/guard/check-fork-boundary.mjs', '// stand-in guard script\n')
  const baseline = generateBaseline(privateRef('v9.9.0'), parse, directory)
  const entries = baseline.entries
  write(directory, BASELINE, `${printJson(baseline)}\n`)
  const register = {
    schema: 'ironorca-register/1',
    basis: {
      upstream_tag: 'v9.9.0',
      commit: baseline.basis.commit,
      file_count: baseline.basis.fileCount,
      workflow_count: baseline.basis.workflowCount,
      read_on: '2026-12-08'
    },
    branches: { recorded: '2026-12-08', main: 'upstream mirror', aidev02: 'pull-request base' },
    rows: Object.keys(INHERITED).map((file) => ({
      path: file,
      decision: 'KEEP',
      qualifier: 'none',
      reason: 'kept'
    })),
    fork_files: [
      REGISTER,
      BASELINE,
      FORK_WORKFLOW,
      '.github/ironorca/guard/check-fork-boundary.mjs'
    ],
    secret_scan: { mode: 'report', exclusions: [], full_history_local_run: {} },
    approved_inherited_edits: [
      {
        path: CLEANUP,
        base_blob_id: entries.find((entry) => entry.path === CLEANUP).blob,
        approved_blob_ids: [],
        owner_record: ''
      }
    ],
    required_checks: { required: false, recorded: '2026-12-08' },
    exposure: { state: 'unknown', recorded: '2026-12-07' },
    coverage: { provided: ['a'], not_provided: ['b'] }
  }
  write(directory, REGISTER, stringify(register))
  git(directory, 'add', '-A')
  git(directory, 'commit', '--quiet', '-m', 'base')
}

// Creates the scratch directory and the template repository once; returns what freshRepo and the tests need.
export function setupFixtures() {
  scratch = mkdtempSync(path.join(tmpdir(), 'ironorca-fork-boundary-'))
  template = path.join(scratch, 'template')
  mkdirSync(template)
  const upstream = path.join(scratch, 'upstream')
  buildUpstream(upstream)
  buildTemplate(template, upstream)
  return { scratch, template, upstream }
}

export function teardownFixtures() {
  rmSync(scratch, { recursive: true, force: true })
}

export function freshRepo() {
  const directory = mkdtempSync(path.join(scratch, 'case-'))
  cpSync(template, directory, { recursive: true })
  return directory
}

export function commitAll(directory) {
  git(directory, 'add', '-A')
  git(directory, 'commit', '--quiet', '--allow-empty', '-m', 'change')
  return git(directory, 'rev-parse', 'HEAD')
}

export function check(directory, options = {}) {
  const result = runGuard({ cwd: directory, parseYaml: parse, head: 'worktree', ...options })
  return { exitCode: result.exitCode, text: result.lines.join('\n') }
}

export function editRegister(directory, change) {
  const register = parse(readFileSync(path.join(directory, REGISTER), 'utf8'))
  change(register)
  write(directory, REGISTER, stringify(register))
}

export function editWorkflow(directory, change) {
  write(directory, FORK_WORKFLOW, change(GUARD_WORKFLOW))
}

const ADDED_WORKFLOW =
  'name: Added\non: pull_request\njobs:\n  added:\n    runs-on: ubuntu-24.04\n    steps: []\n'
const PROOF_WORKFLOW =
  'name: Orca port proof\non:\n  push:\n    branches: [port/**]\njobs:\n  proof:\n    runs-on: ubuntu-24.04\n    timeout-minutes: 10\n    steps: []\n'

// A stand-in for upstream with five tags (annotated: v9.8.0, v9.9.0, v9.9.3; lightweight: v9.9.1, v9.9.2).
// v9.8.0 and v9.9.0 hold the same tree; v9.9.3 and v9.9.1 hold the same tree; v9.9.2 adds fork-owned paths to v9.9.1.
export function buildUpstream(directory) {
  mkdirSync(directory, { recursive: true })
  git(directory, 'init', '--quiet')
  const commit = (message) => git(directory, 'commit', '--quiet', '--allow-empty', '-m', message)
  for (const [file, text] of Object.entries(INHERITED)) {
    write(directory, file, text)
  }
  git(directory, 'add', '-A')
  commit('v9.8.0')
  git(directory, 'tag', '-a', 'v9.8.0', '-m', 'v9.8.0')
  commit('v9.9.0, same tree as v9.8.0')
  git(directory, 'tag', '-a', 'v9.9.0', '-m', 'v9.9.0')
  write(directory, '.github/CODEOWNERS', '* @upstream-owner\n')
  rmSync(path.join(directory, '.github/dependabot.yml'))
  write(directory, '.github/workflows/added.yml', ADDED_WORKFLOW)
  write(directory, CLEANUP, `${INHERITED[CLEANUP]}# upstream edit\n`)
  git(directory, 'add', '-A')
  commit('v9.9.1')
  git(directory, 'tag', 'v9.9.1')
  commit('v9.9.3, same tree as v9.9.1')
  git(directory, 'tag', '-a', 'v9.9.3', '-m', 'v9.9.3')
  git(directory, 'checkout', '--quiet', '--detach', 'v9.9.1')
  write(directory, '.github/workflows/orca-port-proof.yml', PROOF_WORKFLOW)
  write(directory, 'config/scripts/ironorca-x.test.mjs', '// fork-owned path\n')
  git(directory, 'add', '-A')
  commit('v9.9.2, v9.9.1 plus fork-owned paths')
  git(directory, 'tag', 'v9.9.2')
}

// The workflow's own fetch command with a local path for the upstream.
export function fetchTag(directory, tag, upstreamDirectory) {
  git(
    directory,
    'fetch',
    '--quiet',
    '--no-tags',
    upstreamDirectory,
    `refs/tags/${tag}:${privateRef(tag)}`
  )
}

// Makes the work tree the tag's inherited files and rewrites the baseline, basis and rows to match; approval is 'keep' or 'drop'.
export function applyUpdate(directory, tag, approval = 'keep') {
  const ref = privateRef(tag)
  const before = JSON.parse(readFileSync(path.join(directory, BASELINE), 'utf8')).entries.map(
    (entry) => entry.path
  )
  const files = new Map()
  for (const line of git(directory, 'ls-tree', '-r', ref).split('\n')) {
    const tab = line.indexOf('\t')
    const file = line.slice(tab + 1)
    if (file.startsWith('.github/') && !isForkFilePath(file)) {
      files.set(file, gitRaw(directory, 'cat-file', 'blob', line.slice(0, tab).split(' ')[2]))
    }
  }
  for (const file of before.filter((old) => !files.has(old))) {
    rmSync(path.join(directory, file), { force: true })
  }
  for (const [file, text] of files) {
    write(directory, file, text)
  }
  const baseline = generateBaseline(ref, parse, directory)
  write(directory, BASELINE, `${printJson(baseline)}\n`)
  editRegister(directory, (register) => {
    Object.assign(register.basis, {
      upstream_tag: tag,
      commit: baseline.basis.commit,
      file_count: baseline.basis.fileCount,
      workflow_count: baseline.basis.workflowCount
    })
    register.rows = register.rows.filter((row) => !before.includes(row.path) || files.has(row.path))
    for (const file of files.keys()) {
      if (!before.includes(file)) {
        register.rows.push({ path: file, decision: 'KEEP', qualifier: 'none', reason: 'kept' })
      }
    }
    if (approval === 'drop') {
      register.approved_inherited_edits = []
    }
  })
}

// Commits the work tree and returns the commit id; the lifecycle cases use it as the next base.
export function commitUpdate(directory) {
  return commitAll(directory)
}
