// aidev02 fork test (kept behavior: loopback-bind)
import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type * as ProcessHost from '@orca/process-host'
import type { ProcessSpec } from '@orca/process-host/process-spec'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as MacBundle from './serve/updates/mac-app-update-bundle'
import { SERVE_UPDATE_HANDOFF_PATH_ENV } from '../../shared/remote-runtime/serve-supervisor/serve-update-handoff'

const spawnProcessMock = vi.hoisted(() => vi.fn())
const macBundle: { path: string | null } = vi.hoisted(() => ({ path: null }))
// The launcher spawns through the process host; only that edge is replaced, so the real handler,
// launcher, argv builder and update supervisor run.
vi.mock('@orca/process-host', async (importOriginal) => ({
  ...(await importOriginal<typeof ProcessHost>()),
  spawnProcess: spawnProcessMock
}))
vi.mock('./serve/updates/mac-app-update-bundle', async (importOriginal) => ({
  ...(await importOriginal<typeof MacBundle>()),
  getMacAppBundlePath: () => macBundle.path,
  waitForMacBundleVersion: async () => true
}))

import { CORE_HANDLERS } from './commands/cli-lifecycle-handlers'
import { RuntimeClient } from './client'
import { readServeUpdateHandoff } from './serve/updates/serve-update-supervisor'
import { getServeOptions } from '../../main/startup/serve-launch/serve-options'

const EXECUTABLE = '/opt/orca/orca-ide'

class FakeChild extends EventEmitter {
  kill = vi.fn()
  constructor(readonly pid: number) {
    super()
  }
}

function startServe(flags: Map<string, string | boolean>): Promise<void> {
  const client = new RuntimeClient('/unused', undefined, null, null, 'orca')
  return CORE_HANDLERS.serve({ flags, client, cwd: '/unused', json: true })
}

function spawnedSpec(call: number): ProcessSpec {
  return spawnProcessMock.mock.calls[call][0]
}

describe('serve bind reaches the Electron launch argv (aidev02 loopback-bind)', () => {
  const priorExitCode = process.exitCode
  let profile = ''

  beforeEach(async () => {
    profile = await mkdtemp(join(tmpdir(), 'orca-serve-bind-'))
    spawnProcessMock.mockReset()
    macBundle.path = null
    vi.stubEnv('ORCA_APP_EXECUTABLE', EXECUTABLE)
    vi.stubEnv('ORCA_APP_EXECUTABLE_NEEDS_APP_ROOT', '')
    // The Coder template serves on the Electron runtime, the host the loopback pin is wired into.
    vi.stubEnv('ORCA_SERVE_RUNTIME', 'electron')
    vi.stubEnv('ORCA_USER_DATA_PATH', profile)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    process.exitCode = priorExitCode
    await rm(profile, { recursive: true, force: true })
  })

  it.each([
    [undefined, undefined],
    ['127.0.0.1', '127.0.0.1'],
    ['::1', '::1'],
    // UPSTREAM (orcad-bind-address.ts:21-23): the handler resolves the name before it reaches argv.
    ['localhost', '127.0.0.1']
  ])('carries --bind %s from the handler into the Electron argv as %s', async (given, pinned) => {
    const child = new FakeChild(4101)
    spawnProcessMock.mockReturnValueOnce(child)
    const flags = new Map<string, string | boolean>()
    if (given !== undefined) {
      flags.set('bind', given)
    }
    const done = startServe(flags)
    await vi.waitFor(() => expect(spawnProcessMock).toHaveBeenCalledTimes(1))

    const spec = spawnedSpec(0)
    const childArgs = [...(spec.args ?? [])]
    expect(spec.program).toBe(EXECUTABLE)
    expect(getServeOptions([EXECUTABLE, ...childArgs]).bind).toBe(pinned)
    if (pinned === undefined) {
      expect(childArgs).not.toContain('--serve-bind')
    } else {
      expect(childArgs.filter((arg) => arg === '--serve-bind')).toHaveLength(1)
      expect(childArgs[childArgs.indexOf('--serve-bind') + 1]).toBe(pinned)
    }

    child.emit('exit', 0, null)
    await done
    expect(process.exitCode).toBe(0)
  })

  it('refuses a hostname bind before anything is spawned', async () => {
    const flags = new Map<string, string | boolean>([['bind', 'example.com']])
    await expect(startServe(flags)).rejects.toMatchObject({ code: 'invalid_argument' })
    expect(spawnProcessMock).not.toHaveBeenCalled()
  })
})

describe('serve bind survives a supervised respawn (aidev02 loopback-bind)', () => {
  const priorExitCode = process.exitCode
  let profile = ''

  beforeEach(async () => {
    profile = await mkdtemp(join(tmpdir(), 'orca-serve-bind-'))
    spawnProcessMock.mockReset()
    // A macOS app bundle makes the launcher keep an update handoff and respawn after an install.
    macBundle.path = '/fixture/Orca.app'
    vi.stubEnv('ORCA_APP_EXECUTABLE', EXECUTABLE)
    vi.stubEnv('ORCA_APP_EXECUTABLE_NEEDS_APP_ROOT', '')
    vi.stubEnv('ORCA_SERVE_RUNTIME', 'electron')
    vi.stubEnv('ORCA_USER_DATA_PATH', profile)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    process.exitCode = priorExitCode
    macBundle.path = null
    await rm(profile, { recursive: true, force: true })
  })

  it('starts the replacement server with the same bind argv after an update install', async () => {
    const first = new FakeChild(4101)
    const replacement = new FakeChild(4102)
    spawnProcessMock.mockReturnValueOnce(first).mockReturnValueOnce(replacement)
    const done = startServe(new Map<string, string | boolean>([['bind', '127.0.0.1']]))
    await vi.waitFor(() => expect(spawnProcessMock).toHaveBeenCalledTimes(1))

    const firstArgs = [...(spawnedSpec(0).args ?? [])]
    expect(firstArgs[firstArgs.indexOf('--serve-bind') + 1]).toBe('127.0.0.1')
    const handoffPath = spawnedSpec(0).env?.[SERVE_UPDATE_HANDOFF_PATH_ENV]
    if (!handoffPath) {
      throw new Error('the launcher did not hand the update handoff path to the server')
    }
    await writeFile(
      handoffPath,
      JSON.stringify({
        schemaVersion: 1,
        phase: 'install-requested',
        fromVersion: '1.0.51',
        targetVersion: '1.0.61',
        servingPid: first.pid
      })
    )

    first.emit('exit', 0, null)
    await vi.waitFor(() => expect(spawnProcessMock).toHaveBeenCalledTimes(2))
    const respawnedArgs = [...(spawnedSpec(1).args ?? [])]
    expect(respawnedArgs).toEqual(firstArgs)
    expect(getServeOptions([EXECUTABLE, ...respawnedArgs]).bind).toBe('127.0.0.1')

    replacement.emit('message', {
      type: 'orca:serve-ready',
      version: '1.0.61',
      runtimeId: 'fixture'
    })
    await vi.waitFor(async () => expect(await readServeUpdateHandoff(handoffPath)).toBeNull())
    replacement.emit('exit', 0, null)
    await expect(done).resolves.toBeUndefined()
    expect(process.exitCode).toBe(0)
  })
})
