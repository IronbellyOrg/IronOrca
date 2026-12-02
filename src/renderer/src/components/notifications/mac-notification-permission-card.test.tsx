// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import type { NotificationPermissionStatusResult } from '../../../../shared/notifications/notification-settings-types'
import { useMacNotificationPermissionState } from './mac-notification-permission-card'

function PermissionState(): React.JSX.Element {
  const [state] = useMacNotificationPermissionState()
  return <span>{state ?? 'no native permission card'}</span>
}

afterEach(() => vi.unstubAllGlobals())

it.each([true, false])(
  'keeps browser permission separate from native Mac probing: %s',
  async (browser) => {
    const status: NotificationPermissionStatusResult = {
      supported: true,
      platform: 'darwin',
      requested: true,
      ...(browser ? { browser: { secureContext: true, permission: 'granted' as const } } : {})
    }
    const probeDelivery = vi.fn(async () => ({ state: 'delivered' as const, authoritative: false }))
    vi.stubGlobal('api', {
      notifications: { getPermissionStatus: async () => status, probeDelivery }
    })
    const container = document.createElement('div')
    const root = createRoot(container)
    try {
      await act(async () => root.render(<PermissionState />))
      expect(container.textContent).toBe(browser ? 'no native permission card' : 'enabled')
      expect(probeDelivery).toHaveBeenCalledTimes(browser ? 0 : 1)
    } finally {
      await act(async () => root.unmount())
    }
  }
)
