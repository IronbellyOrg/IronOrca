import { afterEach, expect, it, vi } from 'vitest'
import { createGlobalSettingsFixture } from '../../../../shared/settings/global-settings-test-fixture'
import type { NotificationDispatchResult } from '../../../../shared/notifications/notification-settings-types'
import { sendNotificationSettingsTestNotification } from './notification-test-delivery'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), message: vi.fn(), success: vi.fn() } }))

afterEach(() => vi.unstubAllGlobals())

it.each<{
  result: NotificationDispatchResult
  expected: 'browser-accepted' | 'not-sent'
}>([
  { result: { delivered: false, browserAccepted: true }, expected: 'browser-accepted' },
  { result: { delivered: true }, expected: 'not-sent' },
  { result: { delivered: false, reason: 'browser-error' }, expected: 'not-sent' }
])('requires explicit browser acceptance evidence: $expected', async ({ result, expected }) => {
  vi.stubGlobal('window', {
    api: {
      notifications: {
        getPermissionStatus: async () => ({
          supported: true,
          platform: 'darwin',
          requested: true,
          browser: { secureContext: true, permission: 'granted' }
        }),
        dispatch: async () => result,
        playSound: () => {
          throw new Error('Browser tests must not play a local-file sound')
        }
      }
    }
  })
  const { notifications } = createGlobalSettingsFixture()
  notifications.enabled = true
  notifications.customSoundId = 'custom'
  expect(await sendNotificationSettingsTestNotification(notifications, 50)).toBe(expected)
})

it('does not request browser permission from the test action', async () => {
  let permissionRequests = 0
  let deliveries = 0
  vi.stubGlobal('window', {
    api: {
      notifications: {
        getPermissionStatus: async () => ({
          supported: true,
          platform: 'darwin',
          requested: false,
          browser: { secureContext: true, permission: 'default' }
        }),
        requestPermission: async () => {
          permissionRequests += 1
        },
        dispatch: async () => {
          deliveries += 1
          return { delivered: false }
        }
      }
    }
  })
  const { notifications } = createGlobalSettingsFixture()
  notifications.enabled = true
  expect(await sendNotificationSettingsTestNotification(notifications, 50)).toBe('not-sent')
  expect(permissionRequests).toBe(0)
  expect(deliveries).toBe(0)
})
