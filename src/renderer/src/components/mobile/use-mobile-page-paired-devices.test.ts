// @vitest-environment happy-dom

import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StepIndex } from './MobileHero'

const mocks = vi.hoisted(() => ({
  listDevices: vi.fn(),
  revokeDevice: vi.fn(),
  pollDevices: vi.fn()
}))

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn()
  }
}))

// Capture the polling options instead of polling, to isolate the listDevices calls made by this hook.
vi.mock('./pairing/mobile-pairing-device-polling', () => ({
  useMobilePairingDevicePolling: mocks.pollDevices
}))

import { useMobilePagePairedDevices } from './use-mobile-page-paired-devices'

type HookApi = ReturnType<typeof useMobilePagePairedDevices>

let latest: HookApi | null = null

function Probe(): null {
  const [stepIdx, setStepIdx] = useState<StepIndex>(0)
  latest = useMobilePagePairedDevices({ stepIdx, setStepIdx })
  return null
}

const mountedRoots: Root[] = []

function device(deviceId: string): {
  deviceId: string
  name: string
  pairedAt: number
  lastSeenAt: number
} {
  return { deviceId, name: deviceId, pairedAt: 1, lastSeenAt: 2 }
}

async function renderProbe(): Promise<void> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  mountedRoots.push(root)
  await act(async () => {
    root.render(createElement(Probe))
  })
}

describe('useMobilePagePairedDevices', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    latest = null
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: {
        mobile: {
          listDevices: mocks.listDevices,
          revokeDevice: mocks.revokeDevice,
          onDevicesChanged: () => () => {}
        }
      }
    })
  })

  afterEach(async () => {
    await act(async () => {
      for (const root of mountedRoots.splice(0)) {
        root.unmount()
      }
    })
    document.body.innerHTML = ''
  })

  it('keeps pending grants manageable without completing pairing or stopping its poll', async () => {
    const pending = { ...device('pending'), lastSeenAt: 0 }
    mocks.listDevices.mockResolvedValue({ devices: [pending] })
    await renderProbe()
    expect(latest?.stage).toBe('paired') // Management is reachable even before first connection.
    expect(latest?.devices).toEqual([pending])
    await act(async () => {
      latest?.pairAnotherDevice()
    })
    const poll = () =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the poll mock receives the poll options object the hook passes.
      mocks.pollDevices.mock.lastCall![0] as {
        deviceCountAtQr: number
        currentDeviceCount: number
        loadDevices: () => Promise<void>
      }
    expect(poll().deviceCountAtQr).toBe(0)
    mocks.listDevices.mockResolvedValue({
      devices: [pending, { ...device('new-code'), lastSeenAt: 0 }]
    })
    await act(async () => {
      await poll().loadDevices()
    })
    expect(latest?.stage).toBe('flow')
    expect(poll().currentDeviceCount).toBe(0)
    mocks.listDevices.mockResolvedValue({ devices: [pending, device('new-code')] })
    await act(async () => {
      await poll().loadDevices()
    })
    expect(latest?.stage).toBe('paired')
    expect(poll().currentDeviceCount).toBe(1)
    mocks.revokeDevice.mockResolvedValue({ revoked: true })
    mocks.listDevices.mockResolvedValue({ devices: [device('new-code')] })
    await act(async () => {
      await latest?.revokeDevice('pending')
    })
    expect(mocks.revokeDevice).toHaveBeenCalledWith({ deviceId: 'pending' })
    expect(latest?.devices).toEqual([device('new-code')])
  })
})
