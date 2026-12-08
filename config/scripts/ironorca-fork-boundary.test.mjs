import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse, stringify } from 'yaml'
import { runProcessSync } from '@orca/process-host'
import { runGuard } from '../../.github/ironorca/guard/check-fork-boundary.mjs'

const FORK_WORKFLOW = '.github/workflows/ironorca-guards.yml'
const REGISTER = '.github/ironorca/register.yml'
const BASELINE = '.github/ironorca/guard/inherited-file-baseline.json'
const CLEANUP = '.github/workflows/ci-closed-pr-caches.yml'

const GUARD_WORKFLOW = `name: Fork guards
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

const INHERITED = {
  '.github/CODEOWNERS': '* @someone\n',
  '.github/dependabot.yml': 'version: 2\n',
  '.github/workflows/pr.yml':
    'name: PR\non: pull_request\njobs:\n  verify:\n    runs-on: ubuntu-24.04\n    steps: []\n',
  [CLEANUP]:
    'name: Cleanup\non: pull_request_target\njobs:\n  clean:\n    runs-on: ubuntu-24.04\n    steps: []\n'
}

let template
let scratch

function git(directory, ...args) {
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
  return result.stdout.trim()
}

function write(directory, file, text) {
  mkdirSync(path.dirname(path.join(directory, file)), { recursive: true })
  writeFileSync(path.join(directory, file), text)
}

function blobOf(directory, text) {
  write(directory, '.blob-probe', text)
  const blob = git(directory, 'hash-object', '.blob-probe')
  rmSync(path.join(directory, '.blob-probe'))
  return blob
}

function buildTemplate(directory) {
  git(directory, 'init', '--quiet')
  for (const [file, text] of Object.entries(INHERITED)) {
    write(directory, file, text)
  }
  write(directory, FORK_WORKFLOW, GUARD_WORKFLOW)
  write(directory, '.github/ironorca/guard/check-fork-boundary.mjs', '// stand-in guard script\n')
  const entries = Object.entries(INHERITED).map(([file, text]) => ({
    path: file,
    mode: '100644',
    blob: blobOf(directory, text)
  }))
  write(
    directory,
    BASELINE,
    `${JSON.stringify({ schema: 'ironorca-inherited-file-baseline/1', entries }, null, 2)}\n`
  )
  const register = {
    schema: 'ironorca-register/1',
    basis: {
      commit: 'a'.repeat(40),
      file_count: entries.length,
      workflow_count: 2,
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

function freshRepo() {
  const directory = mkdtempSync(path.join(scratch, 'case-'))
  cpSync(template, directory, { recursive: true })
  return directory
}

function commitAll(directory) {
  git(directory, 'add', '-A')
  git(directory, 'commit', '--quiet', '--allow-empty', '-m', 'change')
  return git(directory, 'rev-parse', 'HEAD')
}

function check(directory, options = {}) {
  const result = runGuard({ cwd: directory, parseYaml: parse, head: 'worktree', ...options })
  return { exitCode: result.exitCode, text: result.lines.join('\n') }
}

function editRegister(directory, change) {
  const register = parse(readFileSync(path.join(directory, REGISTER), 'utf8'))
  change(register)
  write(directory, REGISTER, stringify(register))
}

function editWorkflow(directory, change) {
  write(directory, FORK_WORKFLOW, change(GUARD_WORKFLOW))
}

beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'ironorca-fork-boundary-'))
  template = path.join(scratch, 'template')
  mkdirSync(template)
  buildTemplate(template)
})

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true })
})

describe.each(['worktree', 'HEAD'])('fork boundary guard, head %s', (mode) => {
  // Applies a plain file change, then checks the work tree or, for HEAD, a commit of it.
  const run = (change, extra = {}) => {
    const directory = freshRepo()
    const base = git(directory, 'rev-parse', 'HEAD')
    change(directory)
    if (mode === 'HEAD') {
      commitAll(directory)
    }
    return check(directory, { head: mode, base, ...extra })
  }

  it('passes on an unchanged tree', () => {
    const result = run(() => {})
    expect(result.text).toContain('Fork boundary check passed.')
    expect(result.exitCode).toBe(0)
  })

  it('finds a deleted fork path', () => {
    const result = run((directory) =>
      rmSync(path.join(directory, '.github/ironorca/guard/check-fork-boundary.mjs'))
    )
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('FAIL fork-file-survival')
    expect(result.text).toContain(
      '.github/ironorca/guard/check-fork-boundary.mjs: manifest path is missing'
    )
  })

  it('finds a changed inherited file', () => {
    const result = run((directory) => write(directory, '.github/CODEOWNERS', '* @someone-else\n'))
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('.github/CODEOWNERS: inherited file changed')
  })

  it('finds an added inherited file', () => {
    const result = run((directory) => write(directory, '.github/extra.md', 'new\n'))
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('.github/extra.md: inherited file is added or renamed')
  })

  it('finds a deleted inherited file', () => {
    const result = run((directory) => rmSync(path.join(directory, '.github/dependabot.yml')))
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('.github/dependabot.yml: inherited file is deleted or renamed')
  })

  it('finds a renamed inherited file on both sides', () => {
    const result = run((directory) =>
      renameSync(
        path.join(directory, '.github/CODEOWNERS'),
        path.join(directory, '.github/CODEOWNERS.renamed')
      )
    )
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('.github/CODEOWNERS: inherited file is deleted or renamed')
    expect(result.text).toContain('.github/CODEOWNERS.renamed: inherited file is added or renamed')
  })

  it('finds a changed baseline file against the base commit', () => {
    const result = run((directory) => {
      const baseline = JSON.parse(readFileSync(path.join(directory, BASELINE), 'utf8'))
      baseline.entries[0].blob = baseline.entries[0].blob.replace(/.$/, (digit) =>
        digit === '0' ? '1' : '0'
      )
      write(directory, BASELINE, `${JSON.stringify(baseline, null, 2)}\n`)
    })
    expect(result.text).toContain('FAIL baseline-unchanged')
    expect(result.exitCode).toBe(1)
  })

  it('finds a wrong branch record', () => {
    const result = run((directory) =>
      editRegister(directory, (register) => delete register.branches.recorded)
    )
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('FAIL branch-placement')
    expect(result.text).toContain('the dated branch record (main and aidev02) is missing')
  })

  describe('approved inherited edit', () => {
    const edited =
      'name: Cleanup\non: pull_request_target\njobs:\n  clean:\n    runs-on: ubuntu-24.04\n    steps: []\n# two new entries\n'
    const approve = (blobIds, ownerRecord) => (directory) => {
      write(directory, CLEANUP, edited)
      editRegister(directory, (register) => {
        register.approved_inherited_edits[0].approved_blob_ids = blobIds(directory)
        register.approved_inherited_edits[0].owner_record = ownerRecord
      })
    }

    it('passes at the recorded blob id with an owner record', () => {
      const result = run(
        approve((directory) => [blobOf(directory, edited)], 'The owner answered yes on 8 Dec 2026.')
      )
      expect(result.text).toContain('Fork boundary check passed.')
      expect(result.exitCode).toBe(0)
    })

    it('fails at the recorded blob id when the owner record is empty', () => {
      const result = run(approve((directory) => [blobOf(directory, edited)], ''))
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain('an approved blob id needs a non-empty owner_record')
    })

    it('fails at a blob id that is not the recorded one', () => {
      const result = run(approve(() => ['b'.repeat(40)], 'The owner answered yes on 8 Dec 2026.'))
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain('inherited file changed to a blob that is not an approved one')
    })
  })

  describe('fork workflow rules', () => {
    it.each([
      [
        'a paths filter',
        (text) => text.replace('  pull_request:\n', '  pull_request:\n    paths: [src/**]\n'),
        'a trigger has a paths: filter'
      ],
      [
        'a schedule trigger',
        (text) => text.replace('  push:\n', "  schedule:\n    - cron: '0 3 * * *'\n  push:\n"),
        'trigger schedule is not allowed'
      ],
      [
        'a manual trigger',
        (text) => text.replace('  push:\n', '  workflow_dispatch:\n  push:\n'),
        'trigger workflow_dispatch is not allowed'
      ],
      [
        'pull_request_target',
        (text) => text.replace('  push:\n', '  pull_request_target:\n  push:\n'),
        'trigger pull_request_target is not allowed'
      ],
      [
        'a secret in a step',
        (text) => text.replace('echo ok', 'echo ok\n        env:\n          K: ${{ secrets.K }}'),
        'job guard: uses secrets'
      ],
      [
        'a runner variable',
        (text) => text.replace('ubuntu-24.04', '${{ vars.RUNNER }}'),
        'job guard: runs-on must be one literal hosted label'
      ],
      [
        'a self-hosted runner',
        (text) => text.replace('ubuntu-24.04', 'self-hosted'),
        'job guard: runs-on must be one literal hosted label'
      ],
      [
        'a 360 minute timeout',
        (text) => text.replace('timeout-minutes: 10', 'timeout-minutes: 360'),
        'job guard: timeout-minutes must be a number below 360'
      ],
      [
        'a missing timeout',
        (text) => text.replace('    timeout-minutes: 10\n', ''),
        'job guard: timeout-minutes must be a number below 360'
      ],
      [
        'the required check name',
        (text) => text.replace('  guard:\n', '  guard:\n    name: PR checks passed\n'),
        'job guard: a job must not be named "PR checks passed"'
      ],
      [
        'a main push branch',
        (text) => text.replace('branches: [aidev02]', 'branches: [main]'),
        'push.branches must be exactly [aidev02]'
      ],
      [
        'a branch-keyed concurrency group',
        (text) => text.replace('github.event.pull_request.number || github.sha', 'github.ref'),
        'concurrency must be group'
      ],
      [
        'continue-on-error',
        (text) =>
          text.replace(
            '    timeout-minutes: 10\n',
            '    timeout-minutes: 10\n    continue-on-error: true\n'
          ),
        'job guard: continue-on-error is not allowed'
      ]
    ])('finds %s', (_name, change, message) => {
      const result = run((directory) => editWorkflow(directory, change))
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain(message)
    })

    it.each([
      ['the string form', 'on: pull_request\n', 'job guard: uses secrets'],
      ['the list form', 'on: [pull_request, push]\n', 'push.branches must be exactly [aidev02]'],
      [
        'the list form with pull_request_target',
        'on: [pull_request_target]\n',
        'trigger pull_request_target is not allowed'
      ]
    ])('reads %s of on: and still finds a secret and a bad trigger', (_name, onBlock, message) => {
      const result = run((directory) =>
        write(
          directory,
          FORK_WORKFLOW,
          `${GUARD_WORKFLOW.replace(/on:\n(?: {2}.*\n| {4}.*\n)+concurrency:/, `${onBlock}concurrency:`).replace('echo ok', 'echo ok\n        env:\n          K: ${{ secrets.K }}')}`
        )
      )
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain(message)
      expect(result.text).toContain('job guard: uses secrets')
    })
  })

  describe('configuration errors never pass', () => {
    it.each([
      [
        'a missing register',
        (directory) => rmSync(path.join(directory, REGISTER)),
        'register.yml is missing'
      ],
      [
        'a missing baseline',
        (directory) => rmSync(path.join(directory, BASELINE)),
        'inherited-file-baseline.json is missing'
      ],
      [
        'an empty manifest',
        (directory) => editRegister(directory, (register) => (register.fork_files = [])),
        'manifest (fork_files) is empty'
      ],
      [
        'no file matching the fork globs',
        (directory) => {
          rmSync(path.join(directory, '.github/ironorca'), { recursive: true })
          rmSync(path.join(directory, FORK_WORKFLOW))
        },
        'matches the fork-file globs'
      ]
    ])('exits 2 for %s', (_name, change, message) => {
      const result = run(change)
      expect(result.exitCode).toBe(2)
      expect(result.text).toContain(message)
    })
  })
})

describe('fork boundary guard environment', () => {
  it('exits 2 outside a git work tree', () => {
    const directory = mkdtempSync(path.join(scratch, 'plain-'))
    const result = check(directory)
    expect(result.exitCode).toBe(2)
    expect(result.text).toContain('not a git repository')
  })

  it('exits 2 without a YAML parser', () => {
    const result = check(freshRepo(), { parseYaml: undefined })
    expect(result.exitCode).toBe(2)
    expect(result.text).toContain('Bun.YAML is missing')
  })
})
