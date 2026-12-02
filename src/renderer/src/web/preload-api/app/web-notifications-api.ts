import type { PreloadApi } from '../../../../../preload/api-types'
import { attentionOriginWasRead } from '../../../../../shared/agent-session/view/agent-session-attention'
import {
  NotificationAttentionReadFrontiers,
  notificationWasAcknowledged
} from '../../../../../shared/notifications/notification-attention-acknowledgement'
import { isNotificationSourceEnabled } from '../../../../../shared/notifications/notification-source-gate'
import { reserveNotificationCooldown } from '../../../../../shared/notifications/notification-burst-cooldown'
import { buildNotificationOptions } from '../../../../../shared/notifications/notification-options'
import type {
  NotificationDispatchRequest,
  NotificationDispatchResult,
  NotificationPermissionStatusResult
} from '../../../../../shared/notifications/notification-settings-types'
import { translate } from '../../../i18n/i18n'
import { captureNotificationNavigation } from './web-notification-navigation'
import { useAppStore } from '../../../store'
import { getBrowserPlatform } from '../web-storage'

const MAX_ACTIVE_NOTIFICATIONS = 50
const ACCEPTANCE_TIMEOUT_MS = 1000

export function createNotificationsApi(): NonNullable<Partial<PreloadApi>['notifications']> {
  const recent = new Map<string, number>()
  const readFrontiers = new NotificationAttentionReadFrontiers()
  const active = new Map<
    Notification,
    { request: NotificationDispatchRequest; release: () => void }
  >()
  let requested = false

  const getStatus = (): NotificationPermissionStatusResult => ({
    supported: typeof Notification !== 'undefined',
    platform: getBrowserPlatform(),
    requested,
    browser: {
      secureContext: window.isSecureContext === true,
      permission: typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
    }
  })

  const close = (notification: Notification): void => {
    active.get(notification)?.release()
    notification.close()
  }

  return {
    getDesktopAwayState: async () => undefined,
    dispatch: async (request) => {
      if (readFrontiers.covers({ ...request, origin: request.structuredOrigin })) {
        return { delivered: false, reason: 'already-read' }
      }
      const settings = useAppStore.getState().settings?.notifications
      if (!settings?.enabled) {
        return { delivered: false, reason: 'disabled' }
      }
      if (!isNotificationSourceEnabled(settings, request.source, request.agentState)) {
        return { delivered: false, reason: 'source-disabled' }
      }
      if (
        request.notificationSourceId &&
        settings.mutedNotificationSourceIds.includes(request.notificationSourceId)
      ) {
        return { delivered: false, reason: 'host-muted' }
      }
      if (
        settings.suppressWhenFocused &&
        request.isActiveWorktree &&
        document.visibilityState === 'visible' &&
        document.hasFocus()
      ) {
        return { delivered: false, reason: 'suppressed-focus' }
      }
      if (typeof Notification === 'undefined') {
        return { delivered: false, reason: 'not-supported' }
      }
      if (!window.isSecureContext) {
        return { delivered: false, reason: 'insecure-context' }
      }
      if (Notification.permission !== 'granted') {
        return {
          delivered: false,
          reason: Notification.permission === 'denied' ? 'permission-denied' : 'permission-default'
        }
      }
      const identity = JSON.stringify([
        request.executionHost,
        request.attentionKey ?? request.worktreeId ?? request.worktreeLabel ?? 'global'
      ])
      if (request.source !== 'test' && !reserveNotificationCooldown(recent, identity, Date.now())) {
        return { delivered: false, reason: 'cooldown' }
      }
      const notificationId = request.notificationId ?? request.attentionKey
      const tag = notificationId
        ? JSON.stringify([request.executionHost, notificationId])
        : undefined
      const navigate = captureNotificationNavigation(request)
      let notification: Notification
      try {
        const { title, ...options } = buildNotificationOptions(request, translate)
        notification = new Notification(title, { ...options, ...(tag ? { tag } : {}) })
      } catch {
        return { delivered: false, browserAccepted: false, reason: 'browser-error' }
      }
      for (const [previous, entry] of active) {
        if (
          notificationId &&
          (entry.request.notificationId ?? entry.request.attentionKey) === notificationId &&
          entry.request.executionHost === request.executionHost
        ) {
          close(previous)
        }
      }
      while (active.size >= MAX_ACTIVE_NOTIFICATIONS) {
        const oldest = active.keys().next().value
        if (!oldest) {
          break
        }
        close(oldest)
      }
      return new Promise<NotificationDispatchResult>((resolve) => {
        let settled = false
        const settle = (accepted: boolean): void => {
          if (settled) {
            return
          }
          settled = true
          clearTimeout(timer)
          resolve(
            accepted
              ? { delivered: false, browserAccepted: true }
              : { delivered: false, browserAccepted: false, reason: 'browser-error' }
          )
        }
        const release = (): void => {
          active.delete(notification)
          notification.removeEventListener('show', onShow)
          notification.removeEventListener('error', onError)
          notification.removeEventListener('close', onClose)
          notification.removeEventListener('click', onClick)
          settle(false)
        }
        const onShow = (): void => settle(true)
        const onError = (): void => {
          release()
          notification.close()
        }
        const onClose = (): void => release()
        const onClick = (): void => {
          settle(true)
          close(notification)
          navigate()
        }
        // Some browsers omit show; construction acceptance still cannot prove OS display.
        const timer = setTimeout(() => settle(true), ACCEPTANCE_TIMEOUT_MS)
        active.set(notification, { request, release })
        notification.addEventListener('show', onShow)
        notification.addEventListener('error', onError)
        notification.addEventListener('close', onClose)
        notification.addEventListener('click', onClick)
      })
    },
    dismiss: async (ids, paneKeys = [], reads = []) => {
      let dismissed = 0
      for (const [notification, { request }] of active) {
        const read = reads.find(
          (candidate) =>
            candidate.paneKey === request.paneKey &&
            attentionOriginWasRead(request.structuredOrigin, candidate)
        )
        const selected = request.structuredOrigin
          ? Boolean(read)
          : Boolean(
              (request.notificationId && ids.includes(request.notificationId)) ||
              (request.paneKey && paneKeys.includes(request.paneKey))
            )
        if (selected) {
          close(notification)
          dismissed++
        }
      }
      return { dismissed }
    },
    acknowledgeAttention: async (acknowledgement, executionHost) => {
      readFrontiers.accept(acknowledgement, executionHost)
      let dismissed = 0
      for (const [notification, { request }] of active) {
        if (
          notificationWasAcknowledged(
            { ...request, origin: request.structuredOrigin },
            acknowledgement,
            executionHost
          )
        ) {
          close(notification)
          dismissed++
        }
      }
      return { dismissed }
    },
    // The browser client relays nothing to phones, so there is nothing to settle.
    settleStructuredPrompts: () => Promise.resolve(),
    openSystemSettings: () => Promise.resolve(),
    getPermissionStatus: () => Promise.resolve(getStatus()),
    requestPermission: () => {
      if (
        typeof Notification === 'undefined' ||
        !window.isSecureContext ||
        Notification.permission !== 'default'
      ) {
        return Promise.resolve(getStatus())
      }
      requested = true
      // Invoke before yielding so the browser retains the settings click's user activation.
      return Notification.requestPermission().then(() => getStatus())
    },
    probeDelivery: () => Promise.resolve({ state: 'unsupported' as const, authoritative: false }),
    playSound: () => Promise.resolve({ played: false, reason: 'missing-path' })
  }
}
