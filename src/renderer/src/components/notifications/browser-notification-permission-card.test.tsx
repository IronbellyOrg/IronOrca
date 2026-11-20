// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import type { NotificationPermissionStatusResult } from '../../../../shared/notification-settings-types'
import { BrowserNotificationPermissionCard } from './browser-notification-permission-card'
import { NotificationsPane } from '../settings/NotificationsPane'
import { createGlobalSettingsFixture } from '../../../../shared/global-settings-test-fixture'

vi.mock('../settings/use-notification-source-options', () => ({
  useNotificationSourceOptions: () => []
}))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), message: vi.fn(), success: vi.fn() } }))

afterEach(() => vi.unstubAllGlobals())

it('keeps mounting, enabling and testing separate from browser permission and hides local-file sounds', async () => {
  const requestPermission = vi.fn()
  const dispatch = vi.fn()
  const pickAudio = vi.fn()
  vi.stubGlobal('__ORCA_WEB_CLIENT__', true)
  vi.stubGlobal('api', {
    notifications: {
      getPermissionStatus: async () => ({
        supported: true,
        platform: 'darwin',
        requested: false,
        browser: { secureContext: true, permission: 'default' }
      }),
      requestPermission,
      dispatch
    },
    shell: { pickAudio }
  })
  let settings = createGlobalSettingsFixture()
  settings.notifications.enabled = false
  const container = document.createElement('div')
  const root = createRoot(container)
  const render = (): void =>
    root.render(
      <NotificationsPane
        settings={settings}
        updateSettings={(updates) => {
          settings = { ...settings, ...updates }
          render()
        }}
      />
    )
  try {
    await act(async () => render())
    const enable = container.querySelector('[role="switch"]')
    expect(enable).not.toBeNull()
    await act(async () => {
      if (enable instanceof HTMLElement) {
        enable.click()
      }
    })
    expect(settings.notifications.enabled).toBe(true)
    const test = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Send Test Notification')
    )
    expect(test?.disabled).toBe(false)
    await act(async () => test?.click())
    expect(container.textContent).toContain('Custom local-file sounds are not supported')
    expect(container.textContent).not.toContain('Choose Custom File')
    expect(requestPermission).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(pickAudio).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
  }
})

it.each(['granted', 'denied', 'default', 'unsupported'] as const)(
  'observes %s and refreshes changed site permission without prompting',
  async (permission) => {
    let status: NotificationPermissionStatusResult = {
      supported: permission !== 'unsupported',
      platform: 'darwin',
      requested: false,
      browser: { secureContext: true, permission }
    }
    const requestPermission = vi.fn(async () => status)
    vi.stubGlobal('api', {
      notifications: { getPermissionStatus: async () => status, requestPermission }
    })
    const container = document.createElement('div')
    const root = createRoot(container)
    try {
      await act(async () => root.render(<BrowserNotificationPermissionCard />))
      expect(!!container.querySelector('button')).toBe(permission === 'default')
      expect(container.textContent).toContain(
        permission === 'granted'
          ? 'Site permission is allowed'
          : permission === 'denied'
            ? 'browser settings'
            : permission === 'unsupported'
              ? 'not supported'
              : 'not been granted'
      )
      status = {
        ...status,
        supported: true,
        browser: { secureContext: true, permission: 'denied' }
      }
      await act(async () => window.dispatchEvent(new Event('focus')))
      expect(container.textContent).toContain('Do Not Disturb')
      expect(container.querySelector('button')).toBeNull()
      await act(async () => document.dispatchEvent(new Event('visibilitychange')))
      expect(requestPermission).not.toHaveBeenCalled()
    } finally {
      await act(async () => root.unmount())
    }
  }
)

it.each([false, true])(
  'does not offer an unusable permission action (insecure: %s)',
  async (insecure) => {
    vi.stubGlobal('api', {
      notifications: {
        getPermissionStatus: async () => ({
          supported: true,
          platform: 'linux',
          requested: false,
          browser: { secureContext: !insecure, permission: 'default' }
        })
      }
    })
    const container = document.createElement('div')
    const root = createRoot(container)
    try {
      await act(async () => root.render(<BrowserNotificationPermissionCard />))
      expect(container.querySelector('button')).toBeNull()
      if (insecure) {
        expect(container.textContent).toContain('HTTPS')
      }
    } finally {
      await act(async () => root.unmount())
    }
  }
)

it.each([false, true])(
  'keeps dismissal undecided and handles a rejected request (%s)',
  async (reject) => {
    const status = {
      supported: true,
      platform: 'linux',
      requested: false,
      browser: { secureContext: true, permission: 'default' }
    }
    let finish: (() => void) | undefined
    const requestPermission = vi.fn(
      () =>
        new Promise((resolve, rejectRequest) => {
          finish = () => (reject ? rejectRequest(new Error('blocked')) : resolve(status))
        })
    )
    vi.stubGlobal('api', {
      notifications: { getPermissionStatus: async () => status, requestPermission }
    })
    const container = document.createElement('div')
    const root = createRoot(container)
    try {
      await act(async () => root.render(<BrowserNotificationPermissionCard />))
      const button = container.querySelector('button')
      expect(requestPermission).not.toHaveBeenCalled()
      await act(async () => button?.click())
      expect(button?.disabled).toBe(true)
      await act(async () => finish?.())
      expect(container.querySelector('button')?.disabled).toBe(false)
      expect(container.textContent).toContain(reject ? 'Could not update' : 'not been granted')
      expect(requestPermission).toHaveBeenCalledTimes(1)
    } finally {
      await act(async () => root.unmount())
    }
  }
)

it('ignores an older permission read after a newer focus refresh', async () => {
  const status: NotificationPermissionStatusResult = {
    supported: true,
    platform: 'linux',
    requested: false,
    browser: { secureContext: true, permission: 'default' }
  }
  let finishOlderRead: ((value: NotificationPermissionStatusResult) => void) | undefined
  const getPermissionStatus = vi.fn(async () => status)
  const requestPermission = vi.fn()
  vi.stubGlobal('api', { notifications: { getPermissionStatus, requestPermission } })
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<BrowserNotificationPermissionCard />))
    getPermissionStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOlderRead = resolve
        })
    )
    await act(async () => window.dispatchEvent(new Event('focus')))
    getPermissionStatus.mockResolvedValue({
      ...status,
      browser: { secureContext: true, permission: 'denied' }
    })
    await act(async () => window.dispatchEvent(new Event('focus')))
    await act(async () =>
      finishOlderRead?.({
        ...status,
        browser: { secureContext: true, permission: 'granted' }
      })
    )
    expect(container.textContent).toContain(
      'Allow notifications for this site in your browser settings'
    )
    expect(container.querySelector('button')).toBeNull()
    expect(requestPermission).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
  }
})

it.each([false, true])(
  'ignores permission completion after unmount (reject: %s)',
  async (reject) => {
    const status: NotificationPermissionStatusResult = {
      supported: true,
      platform: 'linux',
      requested: false,
      browser: { secureContext: true, permission: 'default' }
    }
    let finish: (() => void) | undefined
    const getPermissionStatus = vi.fn(async () => status)
    const requestPermission = vi.fn(
      () =>
        new Promise<NotificationPermissionStatusResult>((resolve, rejectRequest) => {
          finish = () => (reject ? rejectRequest(new Error('request cancelled')) : resolve(status))
        })
    )
    vi.stubGlobal('api', { notifications: { getPermissionStatus, requestPermission } })
    const container = document.createElement('div')
    const root = createRoot(container)
    await act(async () => root.render(<BrowserNotificationPermissionCard />))
    await act(async () => container.querySelector('button')?.click())
    await act(async () => root.unmount())
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
      finish?.()
    })
    expect(getPermissionStatus).toHaveBeenCalledTimes(1)
    expect(requestPermission).toHaveBeenCalledTimes(1)
  }
)

it('reports a synchronous permission failure and allows an explicit retry', async () => {
  const status: NotificationPermissionStatusResult = {
    supported: true,
    platform: 'linux',
    requested: false,
    browser: { secureContext: true, permission: 'default' }
  }
  const requestPermission = vi.fn(() => {
    throw new Error('permission API unavailable')
  })
  vi.stubGlobal('api', {
    notifications: { getPermissionStatus: async () => status, requestPermission }
  })
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<BrowserNotificationPermissionCard />))
    await act(async () => container.querySelector('button')?.click())
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not update browser permission'
    )
    expect(container.querySelector('button')?.disabled).toBe(false)
    expect(requestPermission).toHaveBeenCalledTimes(1)
    await act(async () => container.querySelector('button')?.click())
    expect(requestPermission).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => root.unmount())
  }
})

it('keeps an external denial when a pending permission action completes', async () => {
  let status: NotificationPermissionStatusResult = {
    supported: true,
    platform: 'linux',
    requested: false,
    browser: { secureContext: true, permission: 'default' }
  }
  const originalStatus = status
  let finish: (() => void) | undefined
  const requestPermission = vi.fn(
    () =>
      new Promise<NotificationPermissionStatusResult>((resolve) => {
        finish = () => resolve(originalStatus)
      })
  )
  vi.stubGlobal('api', {
    notifications: { getPermissionStatus: async () => status, requestPermission }
  })
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<BrowserNotificationPermissionCard />))
    await act(async () => container.querySelector('button')?.click())
    status = { ...status, browser: { secureContext: true, permission: 'denied' } }
    await act(async () => window.dispatchEvent(new Event('focus')))
    await act(async () => finish?.())
    expect(container.textContent).toContain(
      'Allow notifications for this site in your browser settings'
    )
    expect(container.querySelector('button')).toBeNull()
    expect(requestPermission).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
  }
})
