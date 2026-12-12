// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useFloatingTerminalPanelGeometry } from './use-floating-terminal-panel-geometry'

type GeometryInput = Parameters<typeof useFloatingTerminalPanelGeometry>[0]

function Probe({ input }: { input: GeometryInput }): null {
  useFloatingTerminalPanelGeometry(input)
  return null
}

const getFloatingTerminalCwd = vi.fn<(args?: { path?: string }) => Promise<string>>()
const getFloatingMarkdownDirectory = vi.fn<() => Promise<string>>()
const setMarkdownCwd = vi.fn<(cwd: string) => void>()

function makeInput(overrides: Partial<GeometryInput> = {}): GeometryInput {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the markdown cwd path reads only the members this input provides.
  return {
    boundsSourceRef: { current: 'default' },
    committedBoundsRef: { current: null },
    setBounds: vi.fn(),
    maximized: false,
    stagedBoundsRef: { current: null },
    lastPersistedBoundsRef: { current: null },
    setFloatingWorkspacePath: vi.fn(),
    setMarkdownCwd,
    floatingTerminalCwd: '~',
    runtimeEnvironmentKey: '',
    needsTerminalCwd: false,
    needsMarkdownCwd: true,
    ...overrides
  } as unknown as GeometryInput
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('aidev02 floating markdown directory resolution', () => {
  let container: HTMLDivElement
  let root: Root

  function render(input: GeometryInput): void {
    act(() => {
      root.render(<Probe input={input} />)
    })
  }

  beforeEach(() => {
    getFloatingTerminalCwd.mockReset().mockResolvedValue('')
    getFloatingMarkdownDirectory.mockReset()
    setMarkdownCwd.mockReset()
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the markdown cwd path calls only window.api.app.getFloatingTerminalCwd and getFloatingMarkdownDirectory.
    ;(window as unknown as { api: unknown }).api = {
      app: { getFloatingTerminalCwd, getFloatingMarkdownDirectory }
    }
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  it('resolves the markdown directory again once the runtime environment is known', async () => {
    getFloatingMarkdownDirectory.mockResolvedValueOnce('').mockResolvedValueOnce('/srv/notes')
    render(makeInput({ runtimeEnvironmentKey: '' }))
    await flush()
    expect(setMarkdownCwd).toHaveBeenLastCalledWith('')

    render(makeInput({ runtimeEnvironmentKey: 'env-1' }))
    await flush()

    expect(getFloatingMarkdownDirectory).toHaveBeenCalledTimes(2)
    expect(setMarkdownCwd).toHaveBeenLastCalledWith('/srv/notes')
  })

  it('does not resolve again for a re-render with the same runtime environment', async () => {
    getFloatingMarkdownDirectory.mockResolvedValue('/srv/notes')
    render(makeInput({ runtimeEnvironmentKey: 'env-1' }))
    await flush()
    render(makeInput({ runtimeEnvironmentKey: 'env-1' }))
    await flush()

    expect(getFloatingMarkdownDirectory).toHaveBeenCalledTimes(1)
  })

  it('does not resolve while no markdown directory is needed', async () => {
    render(makeInput({ needsMarkdownCwd: false }))
    await flush()

    expect(getFloatingMarkdownDirectory).not.toHaveBeenCalled()
    expect(setMarkdownCwd).not.toHaveBeenCalled()
  })

  it('drops a directory that resolves after the runtime environment changed', async () => {
    let resolveFirst: (path: string) => void = () => {}
    getFloatingMarkdownDirectory
      .mockReturnValueOnce(new Promise<string>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce('/srv/new-notes')
    render(makeInput({ runtimeEnvironmentKey: 'env-old' }))
    render(makeInput({ runtimeEnvironmentKey: 'env-new' }))
    await flush()
    resolveFirst('/srv/old-notes')
    await flush()

    expect(setMarkdownCwd).toHaveBeenCalledTimes(1)
    expect(setMarkdownCwd).toHaveBeenLastCalledWith('/srv/new-notes')
  })
})
