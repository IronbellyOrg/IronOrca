// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeAppEnvironment } from '../../../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import { eraseRpcMethods, type RpcContext } from '../../core'
import { FILE_METHODS } from './files'

let base: string
let notes: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'orca-rpc-floating-notes-')))
  notes = join(base, 'user-data', 'floating-workspace')
  installFakeAppEnvironment({
    getPath: (name) => (name === 'home' ? join(base, 'home') : join(base, 'user-data'))
  })
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

function floatingMarkdownMethod() {
  const method = eraseRpcMethods(FILE_METHODS).find(
    (candidate) => candidate.name === 'files.floatingMarkdownDirectory'
  )
  if (!method?.params) {
    throw new Error('files.floatingMarkdownDirectory method missing')
  }
  return { handler: method.handler, params: method.params }
}

describe('aidev02 files.floatingMarkdownDirectory RPC', () => {
  it('answers this host app-owned notes folder and creates it', async () => {
    const { handler, params } = floatingMarkdownMethod()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads no context member.
    const result = await handler(params.parse({}), {} as unknown as RpcContext, vi.fn())
    expect(result).toEqual({ path: notes })
    expect((await stat(notes)).isDirectory()).toBe(true)
  })

  it('takes no parameters, so a bare request is valid', () => {
    const { params } = floatingMarkdownMethod()
    expect(params.parse(undefined)).toEqual({})
  })
})
