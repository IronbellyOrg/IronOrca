import { useEffect, useRef, useState } from 'react'
import type { NotificationPermissionStatusResult } from '../../../../shared/notification-settings-types'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'

export function BrowserNotificationPermissionCard(): React.JSX.Element | null {
  const [status, setStatus] = useState<NotificationPermissionStatusResult | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const mounted = useRef(false)
  const revision = useRef(0)
  const lifetime = useRef(0)

  useEffect(() => {
    mounted.current = true
    lifetime.current += 1
    const refresh = (): void => {
      const current = ++revision.current
      void window.api.notifications
        .getPermissionStatus()
        .then((next) => {
          if (mounted.current && current === revision.current) {
            setStatus(next)
            setError(false)
          }
        })
        .catch(() => {
          if (mounted.current && current === revision.current) {
            setError(true)
          }
        })
    }
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        refresh()
      }
    }
    refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      mounted.current = false
      revision.current += 1
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const browser = status?.browser
  if (!browser) {
    return null
  }
  const eligible =
    status.supported &&
    browser.secureContext &&
    browser.permission === 'default' &&
    !!window.api.notifications.requestPermission
  const description = !browser.secureContext
    ? translate(
        'notifications.browser.insecure',
        'Browser notifications require a secure connection (HTTPS).'
      )
    : !status.supported || browser.permission === 'unsupported'
      ? translate(
          'notifications.browser.unsupported',
          'Notifications are not supported in this browser. Some mobile browsers require support outside this open-page feature.'
        )
      : browser.permission === 'granted'
        ? translate(
            'notifications.browser.granted',
            'Site permission is allowed. Browser policy, OS notification settings and Do Not Disturb can still prevent alerts.'
          )
        : browser.permission === 'denied'
          ? translate(
              'notifications.browser.denied',
              'Allow notifications for this site in your browser settings, then check OS notification settings and Do Not Disturb.'
            )
          : !window.api.notifications.requestPermission
            ? translate(
                'notifications.browser.actionUnavailable',
                'Browser permission control is unavailable. Check notification permission for this site in your browser settings.'
              )
            : translate(
                'notifications.browser.default',
                'Site permission has not been granted. Allow browser notifications to request alerts while this page is open.'
              )

  const requestPermission = (): void => {
    const request = window.api.notifications.requestPermission
    if (!request || pending) {
      return
    }
    // Keep the browser permission call in the user gesture, before any asynchronous work.
    const requestLifetime = lifetime.current
    let current = ++revision.current
    try {
      const result = request()
      setPending(true)
      setError(false)
      void result
        .then(() => {
          if (!mounted.current || requestLifetime !== lifetime.current) {
            return null
          }
          current = ++revision.current
          return window.api.notifications.getPermissionStatus()
        })
        .then((next) => {
          if (mounted.current && current === revision.current) {
            setStatus(next)
          }
        })
        .catch(() => {
          if (mounted.current && requestLifetime === lifetime.current) {
            setError(true)
          }
        })
        .finally(() => {
          if (mounted.current && requestLifetime === lifetime.current) {
            setPending(false)
          }
        })
    } catch {
      setError(true)
      setPending(false)
    }
  }

  return (
    <section className="space-y-2 rounded-lg border border-border px-4 py-3.5">
      <div className="text-sm font-medium text-foreground">
        {translate('notifications.browser.title', 'Browser notification permission')}
      </div>
      <p
        role="status"
        aria-live="polite"
        className="text-[13px] leading-relaxed text-muted-foreground"
      >
        {description}
      </p>
      {eligible ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={requestPermission}
        >
          {pending
            ? translate('notifications.browser.pending', 'Waiting for browser permission…')
            : translate('notifications.browser.allow', 'Allow browser notifications')}
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="text-[13px] text-destructive">
          {translate(
            'notifications.browser.error',
            'Could not update browser permission. Check site settings in your browser and try again.'
          )}
        </p>
      ) : null}
    </section>
  )
}
