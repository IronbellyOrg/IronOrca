// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  registerRuntimeTerminalTab,
  type RegisteredTerminalTab
} from '@/runtime/hosted-terminals/mounted-surfaces/mounted-terminal-tab-registry'
import { useAppStore } from '@/store/index'
import FeatureTipsModal from './FeatureTipsModal'

const initialState = useAppStore.getState()
const worktreeId = 'repo-1::/tmp/ws'
let unregister: (() => void) | null = null
let input: HTMLTextAreaElement

function mountTerminal(): void {
  const container = document.body.appendChild(document.createElement('div'))
  input = container.appendChild(document.createElement('textarea'))
  const pane = { container, terminal: { focus: () => input.focus(), textarea: input } }
  const getManager = () => ({ getActivePane: () => pane, getPanes: () => [pane] })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: focusing a tab reads only these fields.
  const tab = { tabId: 'tab-1', worktreeId, getManager } as unknown as RegisteredTerminalTab
  unregister = registerRuntimeTerminalTab(tab)
}

const frame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve))

// The observer runs before the next frame and asks for the one after it.
const frames = (): Promise<void> =>
  act(async () => {
    await frame()
    await frame()
    await frame()
  })

async function openTip(): Promise<void> {
  render(<FeatureTipsModal />)
  await act(async () =>
    useAppStore.getState().openModal('feature-tips', { source: 'app_open', tipId: 'cmd-j-palette' })
  )
  expect(screen.getByRole('dialog')).toBeTruthy()
}

const closeTip = (): Promise<void> =>
  act(async () => screen.getByRole('button', { name: 'Close' }).click())

describe('keyboard focus after a feature tip', () => {
  beforeEach(() => {
    vi.stubGlobal('api', { ui: { set: vi.fn().mockResolvedValue(undefined) } })
    useAppStore.setState({
      activeWorktreeId: worktreeId,
      activeView: 'terminal',
      activeTabType: 'terminal',
      activeTabId: 'tab-1'
    })
  })

  afterEach(() => {
    cleanup()
    unregister?.()
    unregister = null
    document.body.replaceChildren()
    useAppStore.setState(initialState, true)
    vi.unstubAllGlobals()
  })

  it('goes to a terminal that mounted behind the tip', async () => {
    await openTip()
    mountTerminal()
    await frames()
    expect(document.activeElement).not.toBe(input)
    await closeTip()
    await frames()
    expect(document.activeElement).toBe(input)
  })

  it('goes to a terminal that mounts only after the tip closed', async () => {
    await openTip()
    await closeTip()
    await frames()
    mountTerminal()
    await frames()
    expect(document.activeElement).toBe(input)
  })

  it('stays away from the terminal when the tip leads to Settings', async () => {
    mountTerminal()
    await openTip()
    await act(async () =>
      document.querySelector<HTMLButtonElement>('[data-slot=dialog-description] button')!.click()
    )
    await frames()
    expect(useAppStore.getState().activeView).toBe('settings')
    expect(document.activeElement).not.toBe(input)
  })

  it('leaves a field alone that the user moved to before the terminal mounted', async () => {
    await openTip()
    await closeTip()
    const field = document.body.appendChild(document.createElement('input'))
    act(() => field.focus())
    mountTerminal()
    await frames()
    expect(document.activeElement).toBe(field)
  })
})
