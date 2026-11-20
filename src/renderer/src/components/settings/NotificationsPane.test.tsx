import { createGlobalSettingsFixture } from '../../../../shared/global-settings-test-fixture'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { GlobalSettings } from '../../../../shared/global-settings-types'
import type { NotificationDispatchRequest } from '../../../../shared/notification-settings-types'
import { getNotificationSoundOptions } from '@/components/notification-sound-options'
import {
  createNotificationVolumeDraftState,
  NotificationsPane,
  resolveNotificationVolumeDraftState,
  sendNotificationSettingsTestNotification
} from './NotificationsPane'

const { toastError, toastMessage, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastMessage: vi.fn(),
  toastSuccess: vi.fn()
}))

vi.mock('sonner', () => ({
  toast: {
    error: toastError,
    message: toastMessage,
    success: toastSuccess
  }
}))

function createSettings(): GlobalSettings {
  return createGlobalSettingsFixture({
    notifications: {
      enabled: true,
      agentTaskComplete: true,
      terminalBell: true,
      suppressWhenFocused: true,
      customSoundId: 'system',
      customSoundPath: null,
      customSoundVolume: 50,
      mutedNotificationSourceIds: [],
      notifyHiddenWorkspaces: false
    }
  })
}

describe('NotificationsPane', () => {
  beforeEach(() => {
    toastError.mockClear()
    toastMessage.mockClear()
    toastSuccess.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([false, true])(
    'does not dispatch or prompt when support is absent (browser metadata: %s)',
    async (browser) => {
      const notifications = {
        getPermissionStatus: async () => ({
          supported: false,
          platform: 'linux' as const,
          requested: false,
          ...(browser ? { browser: { secureContext: false, permission: 'default' as const } } : {})
        }),
        dispatch: vi.fn(),
        requestPermission: vi.fn()
      }
      vi.stubGlobal('window', { api: { notifications } })

      expect(
        await sendNotificationSettingsTestNotification(createSettings().notifications, 50)
      ).toBe('not-sent')
      expect(notifications.dispatch).not.toHaveBeenCalled()
      expect(notifications.requestPermission).not.toHaveBeenCalled()
      expect(toastError).toHaveBeenCalledWith('Notifications are not supported on this system')
    }
  )

  it.each([
    'accepted',
    'permission-default',
    'permission-denied',
    'browser-error',
    'disabled'
  ] as const)('reports browser test outcome honestly: %s', async (outcome) => {
    const notifications = {
      getPermissionStatus: async () => ({
        supported: true,
        platform: 'darwin',
        requested: true,
        browser: { secureContext: true, permission: 'granted' }
      }),
      dispatch: vi.fn(async () => ({
        delivered: false,
        ...(outcome === 'accepted' ? { browserAccepted: true } : { reason: outcome })
      })),
      playSound: vi.fn(),
      openSystemSettings: vi.fn(),
      requestPermission: vi.fn()
    }
    vi.stubGlobal('window', { api: { notifications } })
    const settings = createSettings().notifications
    settings.customSoundId = 'custom'
    expect(await sendNotificationSettingsTestNotification(settings, 50)).toBe(
      outcome === 'accepted' ? 'browser-accepted' : 'not-sent'
    )
    expect(toastSuccess).not.toHaveBeenCalled()
    if (outcome === 'accepted') {
      expect(toastMessage).toHaveBeenCalledWith(
        'Browser accepted the notification request',
        expect.objectContaining({
          description: expect.stringContaining('OS display cannot be confirmed')
        })
      )
    } else {
      expect(toastError).toHaveBeenCalled()
    }
    expect(notifications.playSound).not.toHaveBeenCalled()
    expect(notifications.openSystemSettings).not.toHaveBeenCalled()
    expect(notifications.requestPermission).not.toHaveBeenCalled()
  })

  it.each(['default', 'denied', 'unsupported', 'insecure', 'disabled', 'error'] as const)(
    'does not prompt or dispatch an ineligible browser test: %s',
    async (state) => {
      const notifications = {
        getPermissionStatus: vi.fn(async () => {
          if (state === 'error') {
            throw new Error('unavailable')
          }
          return {
            supported: true,
            platform: 'darwin',
            requested: false,
            browser: {
              secureContext: state !== 'insecure',
              permission:
                state === 'default' || state === 'denied' || state === 'unsupported'
                  ? state
                  : 'granted'
            }
          }
        }),
        dispatch: vi.fn(),
        requestPermission: vi.fn(),
        playSound: vi.fn(),
        openSystemSettings: vi.fn()
      }
      vi.stubGlobal('window', { api: { notifications } })
      const settings = createSettings().notifications
      settings.enabled = state !== 'disabled'
      expect(await sendNotificationSettingsTestNotification(settings, 50)).toBe('not-sent')
      expect(toastError).toHaveBeenCalled()
      expect(toastSuccess).not.toHaveBeenCalled()
      expect(notifications.dispatch).not.toHaveBeenCalled()
      expect(notifications.requestPermission).not.toHaveBeenCalled()
      expect(notifications.playSound).not.toHaveBeenCalled()
      expect(notifications.openSystemSettings).not.toHaveBeenCalled()
    }
  )

  it('preserves custom desktop sound after native delivery', async () => {
    const notifications = {
      getPermissionStatus: async () => ({ supported: true, platform: 'win32', requested: true }),
      dispatch: async () => ({ delivered: true }),
      playSound: vi.fn(async () => ({ played: true }))
    }
    vi.stubGlobal('window', { api: { notifications } })
    const settings = createSettings().notifications
    settings.customSoundId = 'custom'
    expect(await sendNotificationSettingsTestNotification(settings, 73)).toBe('delivered')
    expect(notifications.playSound).toHaveBeenCalledWith({ force: true, volume: 73 })
    expect(toastSuccess).toHaveBeenCalledWith('Test notification sent')
  })

  it('renders built-in notification sound choices in settings', () => {
    const html = renderToStaticMarkup(
      <NotificationsPane settings={createSettings()} updateSettings={vi.fn()} />
    )

    expect(html).toContain('Notification Sound')
    expect(getNotificationSoundOptions(null).map((option) => option.title)).toEqual(
      expect.arrayContaining(['System Default', 'Two Tone', 'Bong', 'Ding'])
    )
  })

  it('resets the volume draft only when the persisted volume changes', () => {
    const state = createNotificationVolumeDraftState(50)
    state.draft = 75

    expect(resolveNotificationVolumeDraftState(state, 50)).toBe(state)
    expect(resolveNotificationVolumeDraftState(state, 25)).toEqual({
      sourceVolume: 25,
      draft: 25
    })
  })

  it('uses native main-process delivery even when renderer permission is stale denied on macOS', async () => {
    const notifications = {
      getPermissionStatus: vi.fn(async () => ({
        supported: true,
        platform: 'darwin' as NodeJS.Platform,
        requested: true
      })),
      dispatch: vi.fn(async (_args: NotificationDispatchRequest) => ({ delivered: true })),
      playSound: vi.fn(),
      openSystemSettings: vi.fn(),
      requestPermission: vi.fn()
    }
    vi.stubGlobal('window', {
      Notification: { permission: 'denied' },
      api: {
        notifications,
        shell: { pickAudio: vi.fn() }
      }
    })

    await sendNotificationSettingsTestNotification(createSettings().notifications, 50)

    // Probe main-process Electron delivery; renderer permission state can remain stale after macOS settings change.
    expect(notifications.dispatch).toHaveBeenCalledWith({
      source: 'test',
      requireDisplayConfirmation: true
    })
    expect(toastError).not.toHaveBeenCalled()
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastMessage).toHaveBeenCalledWith(
      'Test notification requested',
      expect.objectContaining({
        description: 'If no macOS banner appeared, enable Allow notifications for Orca.',
        action: expect.objectContaining({ label: 'Open Settings' })
      })
    )

    const toastOptions = toastMessage.mock.calls[0]?.[1] as
      | { action?: { onClick?: () => void } }
      | undefined
    toastOptions?.action?.onClick?.()
    expect(notifications.openSystemSettings).toHaveBeenCalledTimes(1)
  })

  it('confirms delivered test notifications on platforms where show means displayed', async () => {
    const notifications = {
      getPermissionStatus: vi.fn(async () => ({
        supported: true,
        platform: 'win32' as NodeJS.Platform,
        requested: true
      })),
      dispatch: vi.fn(async (_args: NotificationDispatchRequest) => ({ delivered: true })),
      playSound: vi.fn(),
      openSystemSettings: vi.fn(),
      requestPermission: vi.fn()
    }
    vi.stubGlobal('window', {
      Notification: { permission: 'granted' },
      api: {
        notifications,
        shell: { pickAudio: vi.fn() }
      }
    })

    await sendNotificationSettingsTestNotification(createSettings().notifications, 50)

    expect(toastMessage).not.toHaveBeenCalled()
    expect(toastError).not.toHaveBeenCalled()
    expect(toastSuccess).toHaveBeenCalledWith('Test notification sent')
  })

  it('opens macOS notification settings when the native test notification is not shown', async () => {
    const notifications = {
      getPermissionStatus: vi.fn(async () => ({
        supported: true,
        platform: 'darwin' as NodeJS.Platform,
        requested: true
      })),
      dispatch: vi.fn(async (_args: NotificationDispatchRequest) => ({
        delivered: false,
        reason: 'not-displayed' as const
      })),
      playSound: vi.fn(),
      openSystemSettings: vi.fn(),
      requestPermission: vi.fn()
    }
    vi.stubGlobal('window', {
      Notification: { permission: 'granted' },
      api: {
        notifications,
        shell: { pickAudio: vi.fn() }
      }
    })

    await sendNotificationSettingsTestNotification(createSettings().notifications, 50)

    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith(
      'macOS did not show the notification',
      expect.objectContaining({
        action: expect.objectContaining({ label: 'Open Settings' })
      })
    )

    const toastOptions = toastError.mock.calls[0]?.[1] as
      | { action?: { onClick?: () => void } }
      | undefined
    toastOptions?.action?.onClick?.()
    expect(notifications.openSystemSettings).toHaveBeenCalledTimes(1)
  })

  it('uses Windows notification settings copy when the native test notification is not shown', async () => {
    const notifications = {
      getPermissionStatus: vi.fn(async () => ({
        supported: true,
        platform: 'win32' as NodeJS.Platform,
        requested: true
      })),
      dispatch: vi.fn(async (_args: NotificationDispatchRequest) => ({
        delivered: false,
        reason: 'not-displayed' as const
      })),
      playSound: vi.fn(),
      openSystemSettings: vi.fn(),
      requestPermission: vi.fn()
    }
    vi.stubGlobal('window', {
      Notification: { permission: 'granted' },
      api: {
        notifications,
        shell: { pickAudio: vi.fn() }
      }
    })

    await sendNotificationSettingsTestNotification(createSettings().notifications, 50)

    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith(
      'Windows did not show the notification',
      expect.objectContaining({
        description: 'Enable notifications for Orca in Windows Settings.',
        action: expect.objectContaining({ label: 'Open Settings' })
      })
    )
  })

  it('does not show an inert settings action on platforms without a settings shortcut', async () => {
    const notifications = {
      getPermissionStatus: vi.fn(async () => ({
        supported: true,
        platform: 'linux' as NodeJS.Platform,
        requested: true
      })),
      dispatch: vi.fn(async (_args: NotificationDispatchRequest) => ({
        delivered: false,
        reason: 'not-displayed' as const
      })),
      playSound: vi.fn(),
      openSystemSettings: vi.fn(),
      requestPermission: vi.fn()
    }
    vi.stubGlobal('window', {
      Notification: { permission: 'granted' },
      api: {
        notifications,
        shell: { pickAudio: vi.fn() }
      }
    })

    await sendNotificationSettingsTestNotification(createSettings().notifications, 50)

    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith(
      'System did not show the notification',
      expect.not.objectContaining({
        action: expect.anything()
      })
    )
    expect(notifications.openSystemSettings).not.toHaveBeenCalled()
  })
})
