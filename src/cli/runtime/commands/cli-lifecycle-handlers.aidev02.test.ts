// aidev02 fork test (kept behavior: loopback-bind)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RuntimeClient } from '../client'

const { serveOrcaAppMock } = vi.hoisted(() => ({ serveOrcaAppMock: vi.fn() }))
vi.mock('../launch', () => ({ serveOrcaApp: serveOrcaAppMock }))

import { CORE_HANDLERS } from './cli-lifecycle-handlers'

function runServe(flags: Record<string, string | boolean>): Promise<void> {
  const client = new RuntimeClient('/unused', undefined, null, null, 'orca')
  return CORE_HANDLERS.serve({
    flags: new Map(Object.entries(flags)),
    client,
    cwd: '/unused',
    json: true
  })
}

describe('serve --bind in the lifecycle handler (aidev02 loopback-bind)', () => {
  const priorExitCode = process.exitCode

  beforeEach(() => {
    serveOrcaAppMock.mockReset()
    serveOrcaAppMock.mockResolvedValue(0)
  })

  afterEach(() => {
    process.exitCode = priorExitCode
  })

  it.each(['127.0.0.1', '::1'])('forwards the literal bind %s to the launcher', async (bind) => {
    await runServe({ bind })
    expect(serveOrcaAppMock).toHaveBeenCalledTimes(1)
    expect(serveOrcaAppMock).toHaveBeenCalledWith(expect.objectContaining({ bind, json: true }))
  })

  // UPSTREAM (serve-bind-flag.ts:18-21 and orcad-bind-address.ts:17,21-23): the fork refused both.
  it.each([
    ['localhost', '127.0.0.1'],
    [' 127.0.0.1 ', '127.0.0.1'],
    [' ::1 ', '::1']
  ])('forwards %j to the launcher as the literal IP %s', async (given, bind) => {
    await runServe({ bind: given })
    expect(serveOrcaAppMock).toHaveBeenCalledWith(expect.objectContaining({ bind }))
  })

  it('forwards a null bind when --bind is absent, so the launcher pins nothing', async () => {
    await runServe({})
    expect(serveOrcaAppMock).toHaveBeenCalledWith(expect.objectContaining({ bind: null }))
  })

  it.each([
    [true, 'Missing value for --bind'],
    ['', 'Missing value for --bind'],
    [' ', '--bind expects an address'],
    ['https://127.0.0.1', '--bind expects a literal IP address'],
    ['127.0.0.1:6768', '--bind expects a literal IP address'],
    ['[::1]', '--bind expects a literal IP address'],
    ['false', '--bind expects a literal IP address'],
    ['example.com', '--bind expects a literal IP address'],
    ['fe80::1%eth0', 'does not support scoped IPv6 addresses']
  ])('refuses --bind %j before the launcher is called', async (bind, message) => {
    await expect(runServe({ bind })).rejects.toMatchObject({ code: 'invalid_argument' })
    await expect(runServe({ bind })).rejects.toThrow(message)
    expect(serveOrcaAppMock).not.toHaveBeenCalled()
  })

  it('hands the launcher exit code to the process', async () => {
    serveOrcaAppMock.mockResolvedValue(17)
    await runServe({ bind: '::1' })
    expect(process.exitCode).toBe(17)
  })
})
