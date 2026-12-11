// @vitest-environment happy-dom
// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAddRepoCloneFlow } from './useAddRepoCloneFlow'

const mocks = vi.hoisted(() => ({ browseRuntimeServerDirectory: vi.fn() }))

vi.mock('@/runtime/files/reads/runtime-server-directory-browser', () => ({
  browseRuntimeServerDirectory: mocks.browseRuntimeServerDirectory
}))

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

function flush(): Promise<void> {
  return act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

function renderCloneFlow() {
  return renderHook(() =>
    useAddRepoCloneFlow({
      step: 'clone',
      activeRuntimeEnvironmentId: 'env-1',
      workspaceDir: '/local/workspace',
      fetchWorktrees: vi.fn(async () => undefined),
      onGitRepoReady: vi.fn(async () => undefined)
    })
  )
}

describe('useAddRepoCloneFlow runtime destination prefill', () => {
  beforeEach(() => {
    mocks.browseRuntimeServerDirectory.mockReset()
  })

  it('prefills an empty runtime clone destination with the host workspaces directory', async () => {
    mocks.browseRuntimeServerDirectory.mockResolvedValue({ resolvedPath: '/home/coder' })
    const { result } = renderCloneFlow()
    await flush()

    expect(mocks.browseRuntimeServerDirectory).toHaveBeenCalledTimes(1)
    expect(mocks.browseRuntimeServerDirectory).toHaveBeenCalledWith('env-1', '~')
    expect(result.current.cloneDestination).toBe('/home/coder/workspaces')
  })

  it('keeps a destination typed while the runtime default was resolving', async () => {
    const pending = deferred<{ resolvedPath: string }>()
    mocks.browseRuntimeServerDirectory.mockReturnValue(pending.promise)
    const { result } = renderCloneFlow()
    act(() => result.current.changeCloneDestination('/srv/typed'))
    pending.resolve({ resolvedPath: '/home/coder' })
    await flush()

    expect(result.current.cloneDestination).toBe('/srv/typed')
  })

  it('drops a runtime default that resolves after a reset and keeps the fresh attempt', async () => {
    const stale = deferred<{ resolvedPath: string }>()
    const fresh = deferred<{ resolvedPath: string }>()
    mocks.browseRuntimeServerDirectory
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(fresh.promise)
    const { result } = renderCloneFlow()
    // Why: a host switch reaches resetCloneFlow through the dialog's host-scoped reset.
    act(() => result.current.resetCloneFlow())
    stale.resolve({ resolvedPath: '/home/old' })
    await flush()
    expect(result.current.cloneDestination).toBe('')

    fresh.resolve({ resolvedPath: '/home/new' })
    await flush()
    expect(mocks.browseRuntimeServerDirectory).toHaveBeenCalledTimes(2)
    expect(result.current.cloneDestination).toBe('/home/new/workspaces')
  })

  it('leaves the runtime clone destination empty when the host home cannot be read', async () => {
    mocks.browseRuntimeServerDirectory.mockRejectedValue(new Error('runtime offline'))
    const { result } = renderCloneFlow()
    await flush()

    expect(mocks.browseRuntimeServerDirectory).toHaveBeenCalledTimes(1)
    expect(mocks.browseRuntimeServerDirectory).toHaveBeenCalledWith('env-1', '~')
    expect(result.current.cloneDestination).toBe('')
  })
})
