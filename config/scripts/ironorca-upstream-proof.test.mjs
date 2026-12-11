import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { runProcessSync } from '@orca/process-host'
import {
  generateBaseline,
  printJson
} from '../../.github/ironorca/guard/generate-inherited-file-baseline.mjs'
import {
  BASELINE,
  applyUpdate,
  check,
  commitAll,
  commitUpdate,
  editRegister,
  freshRepo,
  git,
  privateRef,
  setupFixtures,
  teardownFixtures,
  write
} from '../../.github/ironorca/guard/tests/fork-boundary-fixtures.mjs'
import { resolvePinnedBunExecutable } from './tool-invocation/pinned-bun-executable.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
// The vitest worker's process.execPath is Node even when process.versions.bun is set; the generator needs Bun.YAML.
const BUN = resolvePinnedBunExecutable(ROOT, runProcessSync)
const CODEOWNERS = '.github/CODEOWNERS'
const PR = '.github/workflows/pr.yml'
const GENERATOR = fileURLToPath(
  new URL('../../.github/ironorca/guard/generate-inherited-file-baseline.mjs', import.meta.url)
)
const FETCH =
  'git fetch --no-tags --depth=1 https://github.com/stablyai/orca.git refs/tags/v9.9.1:refs/ironorca/upstream/v9.9.1'

beforeAll(() => {
  setupFixtures()
})

afterAll(teardownFixtures)

const update =
  (tag, approval = 'drop') =>
  (directory) =>
    applyUpdate(directory, tag, approval)
const addByte = (file) => (directory) =>
  write(directory, file, `${readFileSync(path.join(directory, file), 'utf8')}x`)

describe.each(['worktree', 'HEAD'])('upstream proof, head %s', (mode) => {
  // Applies `change` to a fresh copy of the template and checks it against the template commit.
  const run = (change, extra = {}) => {
    const directory = freshRepo()
    const base = git(directory, 'rev-parse', 'HEAD')
    change(directory)
    if (mode === 'HEAD') {
      commitAll(directory)
    }
    return check(directory, { head: mode, base, ...extra })
  }

  it.each([
    ['a lightweight tag with changed, added and deleted files', 'v9.9.1', 'drop'],
    ['an annotated tag with the same content', 'v9.9.3', 'drop'],
    ['a metadata-only re-base to a tag with the template content', 'v9.8.0', 'keep']
  ])('accepts_complete_tag_import, %s', (_name, tag, approval) => {
    const result = run(update(tag, approval))
    expect(result.text).toContain('PASS baseline-source')
    expect(result.exitCode).toBe(0)
  })

  it('rejects_edit_on_upstream_changed_file', () => {
    const result = run((directory) => {
      update('v9.9.1')(directory)
      addByte(CODEOWNERS)(directory)
    })
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('inherited file changed')
  })

  it('rejects_edit_on_upstream_unchanged_file', () => {
    const result = run((directory) => {
      update('v9.9.1')(directory)
      addByte(PR)(directory)
    })
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('FAIL inherited-unchanged')
  })

  it('documented_command_recreates_accepted_baseline', () => {
    expect(BUN, 'the pinned Bun is not installed').toBeTruthy()
    const result = run((directory) => {
      update('v9.9.1')(directory)
      write(directory, BASELINE, '{}\n')
      execFileSync(
        BUN,
        [GENERATOR, '--basis', privateRef('v9.9.1'), '--out', path.join(directory, BASELINE)],
        { cwd: directory, stdio: 'pipe' }
      )
    })
    expect(result.text).toContain('PASS baseline-source')
    expect(result.exitCode).toBe(0)
  })

  it('rejects_candidate_generated_baseline', () => {
    const result = run((directory) => {
      update('v9.9.1')(directory)
      write(directory, CODEOWNERS, '* @upstream-owner\n# our edit\n')
      commitAll(directory)
      write(directory, BASELINE, `${printJson(generateBaseline('HEAD', parse, directory))}\n`)
    })
    expect(result.text).toContain('PASS inherited-unchanged')
    expect(result.text).toContain('FAIL baseline-source')
    expect(result.text).toContain(
      'bun .github/ironorca/guard/generate-inherited-file-baseline.mjs --basis refs/ironorca/upstream/v9.9.1'
    )
    expect(result.exitCode).toBe(1)
  })

  it('passes_push_after_merge', () => {
    const directory = freshRepo()
    const previousTip = git(directory, 'rev-parse', 'HEAD')
    update('v9.9.1')(directory)
    commitUpdate(directory)
    const result = check(directory, { head: 'HEAD', base: previousTip })
    expect(result.text).toContain('PASS baseline-source')
    expect(result.exitCode).toBe(0)
  })

  it('valid_tag_without_fetched_ref', () => {
    const result = run((directory) => {
      update('v9.9.1')(directory)
      git(directory, 'update-ref', '-d', privateRef('v9.9.1'))
    })
    expect(result.exitCode).toBe(2)
    expect(result.text).toContain(FETCH)
  })

  it('rejects_wrong_peeled_commit', () => {
    const result = run((directory) => {
      update('v9.9.1')(directory)
      editRegister(directory, (register) => {
        register.basis.commit = 'b'.repeat(40)
      })
    })
    expect(result.text).toContain('FAIL baseline-source')
    expect(result.text).toContain('is not the commit of upstream v9.9.1')
    expect(result.exitCode).toBe(1)
  })

  it.each(['file_count', 'workflow_count'])('rejects_wrong_basis_counts, %s', (key) => {
    const result = run((directory) => {
      update('v9.9.1')(directory)
      editRegister(directory, (register) => {
        register.basis[key] += 1
      })
    })
    expect(result.text).toContain('FAIL baseline-source')
    expect(result.text).toContain(`basis.${key}`)
    expect(result.exitCode).toBe(1)
  })

  it('rejects_raw_tag_path_collision', () => {
    const result = run(update('v9.9.2'))
    expect(result.text).toContain('FAIL baseline-source')
    expect(result.text).toContain(
      '.github/workflows/orca-port-proof.yml: path the fork owns is present in upstream v9.9.2'
    )
    expect(result.text).toContain(
      'config/scripts/ironorca-x.test.mjs: path the fork owns is present in upstream v9.9.2'
    )
    expect(result.exitCode).toBe(1)
  })

  it('all_zero_supplied_base_still_proves', () => {
    const missing = run((directory) => git(directory, 'update-ref', '-d', privateRef('v9.9.0')), {
      base: '0'.repeat(40)
    })
    expect(missing.exitCode).toBe(2)
    expect(missing.text).toContain('was not fetched into refs/ironorca/upstream/v9.9.0')
    expect(missing.text).not.toContain('SKIP')
    const present = run(() => {}, { base: '0'.repeat(40) })
    expect(present.text).toContain('PASS baseline-source')
    expect(present.text).not.toContain('SKIP')
    expect(present.exitCode).toBe(0)
  })

  it('omitted_base_is_explicit_local_skip', () => {
    const result = check(freshRepo(), { head: mode })
    expect(result.text).toContain(
      'SKIP baseline-source: no --base supplied; upstream source not checked'
    )
    expect(result.text).toContain('(no base commit given)')
    expect(result.exitCode).toBe(0)
  })

  describe('generator_config_error_maps_to_two', () => {
    // Points the declared tag at a commit that holds one extra workflow, then lets `damage` break the repository.
    const brokenTag = (text, damage) => (directory) => {
      write(directory, '.github/workflows/broken.yml', text)
      commitAll(directory)
      const commit = git(directory, 'rev-parse', 'HEAD')
      const blob = git(directory, 'rev-parse', 'HEAD:.github/workflows/broken.yml')
      git(directory, 'update-ref', privateRef('v9.9.4'), commit)
      git(directory, 'rm', '--quiet', '--cached', '.github/workflows/broken.yml')
      rmSync(path.join(directory, '.github/workflows/broken.yml'))
      editRegister(directory, (register) => {
        register.basis.upstream_tag = 'v9.9.4'
        register.basis.commit = commit
      })
      damage(directory, blob)
    }
    const expectReadableExitTwo = (result) => {
      expect(result.exitCode).toBe(2)
      expect(result.text).toContain('could not read upstream v9.9.4: ')
      expect(result.text).not.toMatch(/\n\s+at /)
      expect(result.text).not.toContain('TypeError')
    }

    it('a workflow the parser rejects', () => {
      expectReadableExitTwo(run(brokenTag('on: [push\njobs: {\n', () => {})))
    })

    it('a workflow blob missing from the object store', () => {
      expectReadableExitTwo(
        run(
          brokenTag(
            'name: Lost\non: pull_request\njobs:\n  lost:\n    runs-on: ubuntu-24.04\n    steps: []\n',
            (directory, blob) =>
              rmSync(path.join(directory, '.git/objects', blob.slice(0, 2), blob.slice(2)))
          )
        )
      )
    })
  })
})
