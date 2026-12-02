import { vi } from 'vitest'
import { createGlobalSettingsFixture } from '../../../../../shared/settings/global-settings-test-fixture'
import { getDefaultNotificationSettings } from '../../../../../shared/notifications/notification-settings-defaults'
import { createNotificationsApi } from './web-notifications-api'
import { useAppStore } from '@/store'

vi.mock('@/web/preload-api/web-runtime-session', () => ({
  webRuntimeState: { activeEnvironment: { id: 'env-1' } }
}))

export function installBrowserNotificationFixture() {
  const settings = createGlobalSettingsFixture({
    experimentalTerminalAttention: true,
    notifications: {
      ...getDefaultNotificationSettings(),
      enabled: true,
      agentTaskComplete: true,
      suppressWhenFocused: false
    }
  })
  useAppStore.setState({ settings })
  const notifications: BrowserNotification[] = []
  class BrowserNotification extends EventTarget {
    static permission = 'granted'
    closed = false
    constructor(
      readonly title: string,
      readonly options: NotificationOptions
    ) {
      super()
      notifications.push(this)
      queueMicrotask(() => this.dispatchEvent(new Event('show')))
    }
    close(): void {
      this.closed = true
      this.dispatchEvent(new Event('close'))
    }
  }
  vi.stubGlobal('Notification', BrowserNotification)
  const api = createNotificationsApi()
  const dispatch = vi.spyOn(api, 'dispatch')
  const focus = vi.fn()
  vi.stubGlobal('window', {
    isSecureContext: true,
    api: { notifications: api, worktrees: { updateMeta: vi.fn(async () => ({})) } },
    focus
  })
  return { notifications, api, settings, focus, dispatch }
}
