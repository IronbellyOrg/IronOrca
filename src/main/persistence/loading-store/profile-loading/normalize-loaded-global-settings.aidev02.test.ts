// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  closeTestStores,
  createStore,
  testState,
  withPlatform,
  writeDataFile
} from '../../persistence-test-harness'

vi.mock('electron', () => ({
  app: { getPath: () => testState.dir },
  safeStorage: { isEncryptionAvailable: () => false }
}))

describe('aidev02 right-click paste load migration', () => {
  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-right-click-paste-'))
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
  })

  const profileWithRightClickPaste = (terminalRightClickToPaste: boolean) => ({
    schemaVersion: 1,
    repos: [],
    worktreeMeta: {},
    settings: { terminalRightClickToPaste },
    ui: {},
    githubCache: { pr: {}, issue: {} },
    workspaceSession: {}
  })

  it.each(['darwin', 'linux'] as const)(
    'keeps an inherited right-click paste on, and stamps the migration, on %s',
    async (platform) => {
      await withPlatform(platform, async () => {
        writeDataFile(profileWithRightClickPaste(true))
        const settings = createStore().getSettings()
        expect(settings.terminalRightClickToPaste).toBe(true)
        expect(settings.terminalRightClickToPasteDefaultedForPlatform).toBe(true)
      })
    }
  )

  it.each(['darwin', 'linux'] as const)(
    'keeps an explicit right-click paste opt-out off on %s',
    async (platform) => {
      await withPlatform(platform, async () => {
        writeDataFile(profileWithRightClickPaste(false))
        expect(createStore().getSettings().terminalRightClickToPaste).toBe(false)
      })
    }
  )
})
