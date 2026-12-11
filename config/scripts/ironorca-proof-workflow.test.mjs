import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { runUpstreamTag } from '../../.github/ironorca/guard/baseline-source.mjs'
import { describeGuard } from '../../.github/ironorca/guard/check-fork-boundary.mjs'
import { PROOF_WORKFLOW_PATH } from '../../.github/ironorca/guard/fork-file-paths.mjs'
import {
  BASELINE,
  REGISTER,
  applyUpdate,
  blobOf,
  check,
  commitAll,
  editRegister,
  freshRepo,
  git,
  setupFixtures,
  teardownFixtures,
  write
} from '../../.github/ironorca/guard/tests/fork-boundary-fixtures.mjs'

const CODEOWNERS = '.github/CODEOWNERS'
const FREEZE = 'approval changed in an update (basis.commit changes)'

// The shape of the proof workflow drafted in Coder: three push patterns, a dispatch with inputs, read-only permissions,
// a concurrency group keyed on the candidate that never cancels, hosted runners, three timeouts and a step-level continue-on-error.
const PROOF = `name: Orca port proof
on:
  push:
    branches:
      - 'port/**'
      - 'auto/orca-sync-**'
      - 'auto/orca-trial-**'
  workflow_dispatch:
    inputs:
      candidate:
        description: Commit to prove
        required: true
        type: string
permissions:
  contents: read
concurrency:
  group: orca-port-proof-\${{ inputs.candidate || github.sha }}
  cancel-in-progress: false
jobs:
  resolve:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: echo resolve
  proof-fast:
    needs: resolve
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - name: Install
        continue-on-error: true
        run: echo install
  proof-full:
    needs: resolve
    runs-on: ubuntu-latest
    timeout-minutes: 120
    steps:
      - run: echo full
`

const PUSH_BRANCHES = /  push:\n {4}branches:\n(?: {6}- .*\n){3}/
const ON_BLOCK = /\non:\n[\s\S]*?\npermissions:/

beforeAll(() => {
  setupFixtures()
})

afterAll(teardownFixtures)

const list = (directory) =>
  editRegister(directory, (register) => register.fork_files.push(PROOF_WORKFLOW_PATH))

describe.each(['worktree', 'HEAD'])('proof workflow, head %s', (mode) => {
  // Applies `change` to a fresh copy of the template (or of a base that `prepare` built) and checks against that base.
  const run = (change, { prepare = () => {}, extra = {} } = {}) => {
    const directory = freshRepo()
    prepare(directory)
    const base = commitAll(directory)
    change(directory)
    if (mode === 'HEAD') {
      commitAll(directory)
    }
    return check(directory, { head: mode, base, ...extra })
  }
  const install =
    (text, listed = true) =>
    (directory) => {
      write(directory, PROOF_WORKFLOW_PATH, text)
      if (listed) {
        list(directory)
      }
    }

  describe('proof_workflow_policy', () => {
    it('passes the Coder draft shape when it is listed in fork_files', () => {
      const result = run(install(PROOF))
      expect(result.text).toContain('Fork boundary check passed.')
      expect(result.exitCode).toBe(0)
    })

    it.each([
      [
        'push.branches of [aidev02]',
        (text) => text.replace(PUSH_BRANCHES, '  push:\n    branches: [aidev02]\n')
      ],
      [
        'an extra branch',
        (text) =>
          text.replace(
            "      - 'auto/orca-trial-**'\n",
            "      - 'auto/orca-trial-**'\n      - 'extra/**'\n"
          )
      ],
      [
        'a secret',
        (text) =>
          text.replace(
            '      - run: echo resolve',
            '      - env:\n          K: ${{ secrets.K }}\n        run: echo resolve'
          )
      ],
      [
        'runs-on: self-hosted',
        (text) => text.replace('runs-on: ubuntu-latest', 'runs-on: self-hosted')
      ],
      ['pull_request_target', (text) => text.replace('\non:\n', '\non:\n  pull_request_target:\n')],
      [
        'an extra pull_request trigger',
        (text) => text.replace('\non:\n', '\non:\n  pull_request:\n')
      ],
      ['push.tags', (text) => text.replace('  push:\n', "  push:\n    tags: ['v*']\n")],
      [
        'push.branches-ignore',
        (text) => text.replace('  push:\n', '  push:\n    branches-ignore: [main]\n')
      ],
      [
        'push.paths-ignore',
        (text) => text.replace('  push:\n', "  push:\n    paths-ignore: ['docs/**']\n")
      ],
      ['a list-form on:', (text) => text.replace(ON_BLOCK, '\non: [push]\npermissions:')],
      ['a malformed on.push', (text) => text.replace(PUSH_BRANCHES, '  push: [port/**]\n')],
      ['an empty workflow file', () => '']
    ])('fails for %s', (_name, change) => {
      const text = change(PROOF)
      expect(text === PROOF, 'the variant must change the draft').toBe(false)
      const result = run(install(text))
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain(`${PROOF_WORKFLOW_PATH}: `)
    })

    it('gives a survival finding for a missing fork_files entry', () => {
      const result = run(install(PROOF, false))
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain(
        `${PROOF_WORKFLOW_PATH}: fork file is not in the register manifest`
      )
    })

    it('gives a survival finding for a deleted file against the base', () => {
      const result = run((directory) => rmSync(path.join(directory, PROOF_WORKFLOW_PATH)), {
        prepare: install(PROOF)
      })
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain('FAIL fork-file-survival')
      expect(result.text).toContain(`${PROOF_WORKFLOW_PATH}: manifest path is missing`)
    })
  })

  it('aidev02_is_explicitly_unscanned', () => {
    const result = run((directory) =>
      write(directory, '.aidev02/proof/check.mjs', 'export const unlisted = true\n')
    )
    expect(result.text).toContain('Fork boundary check passed.')
    expect(result.exitCode).toBe(0)
    expect(describeGuard().join('\n')).toContain(
      '.aidev02/ is unscanned: the guard does not read what the proof scripts do'
    )
  })

  describe('bad_missing_or_malformed_declaration', () => {
    const declare = (text) => (directory) => write(directory, REGISTER, text)
    const withTag = (tag) => (directory) =>
      editRegister(directory, (register) => {
        if (tag === undefined) {
          delete register.basis.upstream_tag
        } else {
          register.basis.upstream_tag = tag
        }
      })
    const registerText = (directory) => readFileSync(path.join(directory, REGISTER), 'utf8')

    it.each([
      ['a missing tag', withTag(undefined)],
      ['main', withTag('main')],
      ['v1.2.3$(id)', withTag('v1.2.3$(id)')],
      ['--upload-pack=x', withTag('--upload-pack=x')],
      ['malformed YAML', declare('basis: [unterminated\nother: {\n')],
      ['a null register', declare('null\n')]
    ])('treats %s as no tag', (_name, change) => {
      const directory = freshRepo()
      const base = git(directory, 'rev-parse', 'HEAD')
      change(directory)
      if (mode === 'HEAD') {
        commitAll(directory)
      }
      const tag = runUpstreamTag({
        cwd: directory,
        head: mode,
        parseYaml: parse,
        registerPath: REGISTER
      })
      expect(tag).toEqual({ exitCode: 0, lines: [] })
      const result = check(directory, { head: mode, base })
      expect(result.exitCode).toBe(1)
      expect(result.text).toContain('basis.upstream_tag must name a stable upstream tag')
      expect(result.text).not.toContain('was not fetched')
    })

    // A head that adds a fresh approval while basis.commit changes: a usable base would flag it.
    const freshApproval = (directory) => {
      applyUpdate(directory, 'v9.9.1', 'keep')
      const text = `${readFileSync(path.join(directory, CODEOWNERS), 'utf8')}# our edit\n`
      write(directory, CODEOWNERS, text)
      const entry = {
        path: CODEOWNERS,
        base_blob_id: JSON.parse(readFileSync(path.join(directory, BASELINE), 'utf8')).entries.find(
          (item) => item.path === CODEOWNERS
        ).blob,
        approved_blob_ids: [blobOf(directory, text)],
        owner_record: 'The owner answered yes on 8 Dec 2026.'
      }
      editRegister(directory, (register) => register.approved_inherited_edits.push(entry))
    }

    it('flags the fresh approval against a usable base (the control)', () => {
      const result = run(freshApproval)
      expect(result.text).toContain(FREEZE)
      expect(result.exitCode).toBe(1)
    })

    // Each case commits a base whose register is unusable, restores the head register, then adds the fresh approval.
    it.each([
      ['a base without a register file', null],
      ['a base whose register does not parse', 'basis: [unterminated\nother: {\n'],
      ['a base whose register parses to a string', 'just some text\n']
    ])('skips only the approval freeze for %s', (_name, baseRegister) => {
      const directory = freshRepo()
      const original = registerText(directory)
      if (baseRegister === null) {
        rmSync(path.join(directory, REGISTER))
      } else {
        write(directory, REGISTER, baseRegister)
      }
      const base = commitAll(directory)
      write(directory, REGISTER, original)
      freshApproval(directory)
      if (mode === 'HEAD') {
        commitAll(directory)
      }
      const result = check(directory, { head: mode, base })
      expect(result.text).not.toContain(FREEZE)
      expect(result.text).toContain('PASS baseline-source')
      editRegister(directory, (register) => {
        register.basis.commit = 'b'.repeat(40)
      })
      if (mode === 'HEAD') {
        commitAll(directory)
      }
      const broken = check(directory, { head: mode, base })
      expect(broken.text).toContain('FAIL baseline-source')
      expect(broken.text).not.toContain(FREEZE)
    })

    it('skips only the approval freeze for an all-zero base', () => {
      const clean = run(freshApproval, { extra: { base: '0'.repeat(40) } })
      expect(clean.text).not.toContain(FREEZE)
      expect(clean.text).toContain('PASS baseline-source')
      const broken = run(
        (directory) => {
          freshApproval(directory)
          editRegister(directory, (register) => {
            register.basis.commit = 'b'.repeat(40)
          })
        },
        { extra: { base: '0'.repeat(40) } }
      )
      expect(broken.text).toContain('FAIL baseline-source')
      expect(broken.text).not.toContain(FREEZE)
    })
  })
})
