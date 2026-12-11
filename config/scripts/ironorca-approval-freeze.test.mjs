import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  BASELINE,
  CLEANUP,
  INHERITED,
  applyUpdate,
  blobOf,
  check,
  commitUpdate,
  editRegister,
  freshRepo,
  setupFixtures,
  teardownFixtures,
  write
} from '../../.github/ironorca/guard/tests/fork-boundary-fixtures.mjs'

const PR = '.github/workflows/pr.yml'
const CODEOWNERS = '.github/CODEOWNERS'
const OWNER = 'The owner answered yes on 8 Dec 2026.'
const FREEZE =
  'approval changed in an update (basis.commit changes): entries may only be removed; drop it here and re-approve in a later pull request'
const editedPr = `${INHERITED[PR]}# our edit\n`
const editedCleanup = `${INHERITED[CLEANUP]}# our edit\n`

beforeAll(() => {
  setupFixtures()
})

afterAll(teardownFixtures)

// Writes the edited file and returns an approval entry for it, based on the baseline now in the directory.
function entryFor(directory, file, text, ownerRecord = OWNER) {
  const baseline = JSON.parse(readFileSync(path.join(directory, BASELINE), 'utf8'))
  write(directory, file, text)
  return {
    path: file,
    base_blob_id: baseline.entries.find((entry) => entry.path === file).blob,
    approved_blob_ids: [blobOf(directory, text)],
    owner_record: ownerRecord
  }
}

const setApprovals = (directory, entries) =>
  editRegister(directory, (register) => {
    register.approved_inherited_edits = entries
  })

const update = (approval) => (directory) => applyUpdate(directory, 'v9.9.1', approval)

// Our approved edit of pr.yml, which the update leaves alone, committed in the base.
const seedPr = (directory) => setApprovals(directory, [entryFor(directory, PR, editedPr)])

// The update replaces every inherited file, so a kept approval gets its edit written again on top.
const updateKeepingPr = (directory) => {
  applyUpdate(directory, 'v9.9.1', 'keep')
  write(directory, PR, editedPr)
}

describe.each(['worktree', 'HEAD'])('approval freeze, head %s', (mode) => {
  // Builds the base with `prepare` and commits it, applies `change`, then checks against that base.
  const run = (prepare, change) => {
    const directory = freshRepo()
    prepare(directory)
    const base = commitUpdate(directory)
    change(directory)
    if (mode === 'HEAD') {
      commitUpdate(directory)
    }
    return check(directory, { head: mode, base })
  }

  it('fresh_update_then_later_run_reproves', () => {
    const unrelated = run(update('drop'), (directory) =>
      write(directory, '.github/ironorca/guard/check-fork-boundary.mjs', '// edited stand-in\n')
    )
    expect(unrelated.text).toContain('PASS baseline-source')
    expect(unrelated.exitCode).toBe(0)
    const corrupted = run(update('drop'), (directory) => {
      write(directory, CODEOWNERS, '* @someone-sneaky\n')
      const baseline = JSON.parse(readFileSync(path.join(directory, BASELINE), 'utf8'))
      baseline.entries.find((entry) => entry.path === CODEOWNERS).blob = blobOf(
        directory,
        '* @someone-sneaky\n'
      )
      write(directory, BASELINE, `${JSON.stringify(baseline, null, 2)}\n`)
    })
    expect(corrupted.text).toContain('PASS inherited-unchanged')
    expect(corrupted.text).toContain('FAIL baseline-source')
    expect(corrupted.exitCode).toBe(1)
  })

  it.each([
    ['equal', () => {}],
    [
      'with its YAML keys reordered',
      (directory) =>
        editRegister(directory, (register) => {
          register.approved_inherited_edits = register.approved_inherited_edits.map((entry) =>
            Object.fromEntries(Object.entries(entry).toReversed())
          )
        })
    ]
  ])('keeps_approval_if_upstream_blob_unchanged, entry kept %s', (_name, reorder) => {
    const result = run(seedPr, (directory) => {
      updateKeepingPr(directory)
      reorder(directory)
    })
    expect(result.text).toContain('Fork boundary check passed.')
    expect(result.exitCode).toBe(0)
  })

  it('rejects_stale_approval', () => {
    const result = run(
      (directory) => setApprovals(directory, [entryFor(directory, CLEANUP, editedCleanup)]),
      update('keep')
    )
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('approved edit base_blob_id does not equal the baseline blob id')
    expect(result.text).toContain('drop the entry in the update PR; re-approve in a later PR')
  })

  it.each([
    [
      'a fresh approval for .github/CODEOWNERS',
      (directory) => {
        const entry = entryFor(directory, CODEOWNERS, '* @upstream-owner\n# our edit\n')
        editRegister(directory, (register) => register.approved_inherited_edits.push(entry))
      }
    ],
    [
      'a changed approved_blob_ids',
      (directory) => {
        const changed = `${editedPr}# second edit\n`
        write(directory, PR, changed)
        editRegister(directory, (register) => {
          register.approved_inherited_edits[0].approved_blob_ids = [blobOf(directory, changed)]
        })
      }
    ],
    [
      'a changed owner_record',
      (directory) =>
        editRegister(directory, (register) => {
          register.approved_inherited_edits[0].owner_record = 'A different owner answer.'
        })
    ],
    [
      'a changed base_blob_id',
      (directory) =>
        editRegister(directory, (register) => {
          register.approved_inherited_edits[0].base_blob_id = 'c'.repeat(40)
        })
    ]
  ])('rejects_approval_change_in_update, %s', (_name, change) => {
    const result = run(seedPr, (directory) => {
      updateKeepingPr(directory)
      change(directory)
    })
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain(FREEZE)
  })

  it('accepts_reapproval_in_later_pr', () => {
    let first
    const result = run(
      (directory) => {
        // An approval is committed first, then the update commit drops it.
        first = entryFor(directory, PR, editedPr)
        setApprovals(directory, [first])
        commitUpdate(directory)
        applyUpdate(directory, 'v9.9.1', 'drop')
      },
      (directory) => {
        const again = entryFor(directory, PR, editedPr)
        expect(again.approved_blob_ids).toEqual(first.approved_blob_ids)
        setApprovals(directory, [again])
      }
    )
    expect(result.text).toContain('Fork boundary check passed.')
    expect(result.exitCode).toBe(0)
  })

  it('null_approval_entry_in_update', () => {
    const result = run(update('drop'), (directory) =>
      editRegister(directory, (register) => {
        register.approved_inherited_edits = [null]
        register.basis.commit = 'b'.repeat(40)
      })
    )
    expect(result.exitCode).toBe(1)
    expect(result.text).toContain('FAIL register-shape')
    expect(result.text).toContain('an approved edit needs a path and a 40-hex base_blob_id')
  })
})
