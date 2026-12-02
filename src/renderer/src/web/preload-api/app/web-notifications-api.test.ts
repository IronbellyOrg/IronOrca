// @vitest-environment happy-dom

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import type { StructuredAttentionOrigin } from '../../../../../shared/agent-session/view/agent-session-attention'
import { createNotificationsApi } from './web-notifications-api'

import { useAppStore } from '../../../store'

class BrowserNotification extends EventTarget {
  static permission: NotificationPermission = 'granted'
  static instances: BrowserNotification[] = []
  static fail = false
  static requestPermission = vi.fn(async () => BrowserNotification.permission)
  closed = false
  constructor(
    readonly title: string,
    readonly options: NotificationOptions
  ) {
    super()
    if (BrowserNotification.fail) {
      throw new TypeError('Unsupported constructor')
    }
    BrowserNotification.instances.push(this)
  }
  close(): void {
    this.closed = true
    this.dispatchEvent(new Event('close'))
  }
}

let settings = getDefaultSettings('~')
const request = { source: 'agent-task-complete', worktreeId: 'workspace' } as const
const latest = (): BrowserNotification => {
  const notification = BrowserNotification.instances.at(-1)
  if (!notification) {
    throw new Error('Expected a browser notification')
  }
  return notification
}
async function accept(api: ReturnType<typeof createNotificationsApi>, args = request) {
  const pending = api.dispatch(args)
  latest().dispatchEvent(new Event('show'))
  return pending
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-20T12:00:00Z'))
  settings = getDefaultSettings('~')
  settings.notifications.enabled = true
  settings.notifications.terminalBell = true
  useAppStore.setState({ settings })
  BrowserNotification.permission = 'granted'
  BrowserNotification.instances = []
  BrowserNotification.fail = false
  BrowserNotification.requestPermission.mockClear()
  vi.stubGlobal('Notification', BrowserNotification)
  vi.stubGlobal('isSecureContext', true)
  vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
})
afterEach(() => {
  useAppStore.setState({ settings: null })
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('waits for settings hydration and reads preference changes at dispatch time', async () => {
  const api = createNotificationsApi()
  useAppStore.setState({ settings: null })
  expect(await api.dispatch(request)).toEqual({ delivered: false, reason: 'disabled' })
  useAppStore.setState({ settings })
  expect(await accept(api)).toEqual({ delivered: false, browserAccepted: true })
  useAppStore.setState({
    settings: { ...settings, notifications: { ...settings.notifications, enabled: false } }
  })
  expect(await api.dispatch(request)).toEqual({ delivered: false, reason: 'disabled' })
  expect(BrowserNotification.instances).toHaveLength(1)
})

it.each(['missing', 'insecure', 'default', 'denied'] as const)(
  'rejects %s without prompting',
  async (state) => {
    if (state === 'missing') {
      vi.stubGlobal('Notification', undefined)
    }
    if (state === 'insecure') {
      vi.stubGlobal('isSecureContext', false)
    }
    if (state === 'default' || state === 'denied') {
      BrowserNotification.permission = state
    }
    const api = createNotificationsApi()
    await api.getPermissionStatus()
    expect(await api.probeDelivery()).toEqual({ state: 'unsupported', authoritative: false })
    expect(await api.dispatch(request)).toEqual({
      delivered: false,
      reason: {
        missing: 'not-supported',
        insecure: 'insecure-context',
        default: 'permission-default',
        denied: 'permission-denied'
      }[state]
    })
    expect(BrowserNotification.instances).toHaveLength(0)
    expect(BrowserNotification.requestPermission).not.toHaveBeenCalled()
  }
)

it('requests permission synchronously only for an explicit eligible action, preserving default', async () => {
  BrowserNotification.permission = 'default'
  const api = createNotificationsApi()
  const pending = api.requestPermission?.()
  expect(BrowserNotification.requestPermission).toHaveBeenCalledTimes(1)
  expect(await pending).toMatchObject({ requested: true, browser: { permission: 'default' } })
  await api.getPermissionStatus()
  await api.dispatch(request)
  await api.probeDelivery()
  expect(BrowserNotification.requestPermission).toHaveBeenCalledTimes(1)
  BrowserNotification.permission = 'denied'
  await api.requestPermission?.()
  expect(BrowserNotification.requestPermission).toHaveBeenCalledTimes(1)
})

it('does not swallow permission request rejection', async () => {
  BrowserNotification.permission = 'default'
  BrowserNotification.requestPermission.mockRejectedValueOnce(new Error('Blocked'))
  await expect(createNotificationsApi().requestPermission?.()).rejects.toThrow('Blocked')
})

it('formats real content but reports only browser acceptance even when confirmation is requested', async () => {
  const api = createNotificationsApi()
  const pending = api.dispatch({
    ...request,
    agentState: 'blocked',
    agentType: 'codex',
    worktreeLabel: 'Workspace',
    agentLastAssistantMessage: 'Please choose',
    requireDisplayConfirmation: true
  })
  expect(latest().title).toContain('needs input')
  expect(latest().options.body).toBe('Please choose')
  latest().dispatchEvent(new Event('show'))
  expect(await pending).toEqual({ delivered: false, browserAccepted: true })
  expect(await api.playSound()).toEqual({ played: false, reason: 'missing-path' })
})

it('bounds acceptance waiting and handles constructor and asynchronous errors honestly', async () => {
  const api = createNotificationsApi()
  BrowserNotification.fail = true
  expect(await api.dispatch({ source: 'test' })).toEqual({
    delivered: false,
    browserAccepted: false,
    reason: 'browser-error'
  })
  BrowserNotification.fail = false
  const failed = api.dispatch({ source: 'test', notificationId: 'failed' })
  const notification = latest()
  notification.dispatchEvent(new Event('error'))
  expect(await failed).toEqual({
    delivered: false,
    browserAccepted: false,
    reason: 'browser-error'
  })
  expect(notification.closed).toBe(true)
  expect(await api.dismiss(['failed'])).toEqual({ dismissed: 0 })
  const fallback = api.dispatch({ source: 'test' })
  await vi.advanceTimersByTimeAsync(1000)
  expect(await fallback).toEqual({ delivered: false, browserAccepted: true })
})

it('reads current settings and rejects master, event and source mutes before constructing', async () => {
  const api = createNotificationsApi()
  settings.notifications.enabled = false
  expect(await api.dispatch(request)).toMatchObject({ reason: 'disabled' })
  settings.notifications.enabled = true
  settings.notifications.agentTaskComplete = false
  expect(await api.dispatch(request)).toMatchObject({ reason: 'source-disabled' })
  settings.notifications.terminalBell = false
  expect(await api.dispatch({ source: 'terminal-bell' })).toMatchObject({
    reason: 'source-disabled'
  })
  settings.notifications.agentTaskComplete = true
  settings.notifications.mutedNotificationSourceIds = ['local']
  expect(await api.dispatch({ ...request, notificationSourceId: 'local' })).toMatchObject({
    reason: 'host-muted'
  })
  expect(BrowserNotification.instances).toHaveLength(0)
  settings.notifications.mutedNotificationSourceIds = []
  expect(await accept(api)).toMatchObject({ browserAccepted: true })
})

it('uses separate completion and needs-input switches and host-qualified burst identities', async () => {
  const api = createNotificationsApi()
  settings.notifications.agentTaskComplete = false
  settings.notifications.agentNeedsInput = true
  const send = async (executionHost: `runtime:${string}`) => {
    const pending = api.dispatch({ ...request, agentState: 'waiting', executionHost })
    latest().dispatchEvent(new Event('show'))
    return pending
  }
  expect(await send('runtime:first')).toMatchObject({ browserAccepted: true })
  expect(await send('runtime:second')).toMatchObject({ browserAccepted: true })
  settings.notifications.agentNeedsInput = false
  expect(await api.dispatch({ ...request, agentState: 'waiting' })).toMatchObject({
    reason: 'source-disabled'
  })
  expect(BrowserNotification.instances).toHaveLength(2)
})

it('retires acknowledged structured alerts by host and prevents delayed replay', async () => {
  const api = createNotificationsApi()
  const scope = {
    executionHostId: 'local',
    wslDistro: null,
    workspaceId: 'workspace',
    workspaceKind: 'folder'
  } as const
  const structuredOrigin = {
    scope,
    sessionId: 'session',
    cause: { kind: 'completion', requestId: 'turn' },
    journalCursor: { epoch: 'epoch', sequence: 5 }
  } as const
  const args = { ...request, structuredOrigin, executionHost: 'runtime:first' } as const
  const pending = api.dispatch(args)
  const notification = latest()
  notification.dispatchEvent(new Event('show'))
  await pending
  const acknowledgement = {
    reads: [{ scope, sessionId: 'session', observedCursor: { epoch: 'epoch', sequence: 5 } }]
  }
  expect(await api.acknowledgeAttention(acknowledgement, 'runtime:other')).toEqual({ dismissed: 0 })
  expect(await api.acknowledgeAttention(acknowledgement, 'runtime:first')).toEqual({ dismissed: 1 })
  expect(notification.closed).toBe(true)
  expect(await api.dispatch(args)).toEqual({ delivered: false, reason: 'already-read' })
  expect(BrowserNotification.instances).toHaveLength(1)
})

it('suppresses the active workspace only with visible document focus', async () => {
  const api = createNotificationsApi()
  settings.notifications.suppressWhenFocused = true
  vi.mocked(document.hasFocus).mockReturnValue(true)
  expect(await api.dispatch({ ...request, isActiveWorktree: true })).toMatchObject({
    reason: 'suppressed-focus'
  })
  vi.mocked(document.hasFocus).mockReturnValue(false)
  const background = api.dispatch({ ...request, isActiveWorktree: true })
  latest().dispatchEvent(new Event('show'))
  expect(await background).toMatchObject({ browserAccepted: true })
  vi.mocked(document.hasFocus).mockReturnValue(true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  const hidden = api.dispatch({ ...request, worktreeId: 'other', isActiveWorktree: true })
  latest().dispatchEvent(new Event('show'))
  expect(await hidden).toMatchObject({ browserAccepted: true })
})

it('shares the five-second workspace cooldown across events, isolates attention keys and bypasses tests', async () => {
  const api = createNotificationsApi()
  await accept(api)
  expect(await api.dispatch({ ...request, source: 'terminal-bell' })).toMatchObject({
    reason: 'cooldown'
  })
  for (const attentionKey of ['first', 'second']) {
    const pending = api.dispatch({ ...request, attentionKey })
    latest().dispatchEvent(new Event('show'))
    expect(await pending).toMatchObject({ browserAccepted: true })
  }
  expect(await api.dispatch({ ...request, attentionKey: 'first' })).toMatchObject({
    reason: 'cooldown'
  })
  for (let i = 0; i < 2; i++) {
    const pending = api.dispatch({ source: 'test' })
    latest().dispatchEvent(new Event('show'))
    expect(await pending).toMatchObject({ browserAccepted: true })
  }
  await vi.advanceTimersByTimeAsync(5000)
  expect(await accept(api)).toMatchObject({ browserAccepted: true })
})

it('replaces matching identities and releases closed, dismissed and evicted instances', async () => {
  const api = createNotificationsApi()
  const send = async (notificationId: string) => {
    const pending = api.dispatch({ source: 'test', notificationId, paneKey: 'pane' })
    latest().dispatchEvent(new Event('show'))
    await pending
    return latest()
  }
  const first = await send('same')
  await send('same')
  expect(first.closed).toBe(true)
  expect(await api.dismiss(['same'])).toEqual({ dismissed: 1 })
  const closed = await send('closed')
  closed.close()
  expect(await api.dismiss(['closed'])).toEqual({ dismissed: 0 })
  const oldest = await send('oldest')
  for (let i = 0; i < 50; i++) {
    await send(String(i))
  }
  expect(oldest.closed).toBe(true)
  expect(await api.dismiss([], ['pane'])).toEqual({ dismissed: 50 })
})

it('settles pending replacements once and ignores late events from retired instances', async () => {
  const api = createNotificationsApi()
  const first = api.dispatch({ source: 'test', notificationId: 'same' })
  const retired = latest()
  const second = api.dispatch({ source: 'test', notificationId: 'same' })
  const current = latest()
  expect(await first).toEqual({ delivered: false, browserAccepted: false, reason: 'browser-error' })
  expect(retired.closed).toBe(true)
  retired.dispatchEvent(new Event('show'))
  retired.dispatchEvent(new Event('error'))
  retired.dispatchEvent(new Event('close'))
  current.dispatchEvent(new Event('show'))
  expect(await second).toEqual({ delivered: false, browserAccepted: true })
  await vi.advanceTimersByTimeAsync(1000)
  expect(await api.dismiss(['same'])).toEqual({ dismissed: 1 })
  expect(current.closed).toBe(true)
  expect(vi.getTimerCount()).toBe(0)
})

it('preserves the previous notification when its replacement constructor fails', async () => {
  const api = createNotificationsApi()
  const original = api.dispatch({ source: 'test', notificationId: 'replace' })
  const notification = latest()
  notification.dispatchEvent(new Event('show'))
  await original
  BrowserNotification.fail = true
  expect(await api.dispatch({ source: 'test', notificationId: 'replace' })).toEqual({
    delivered: false,
    browserAccepted: false,
    reason: 'browser-error'
  })
  expect(notification.closed).toBe(false)
  expect(await api.dismiss(['replace'])).toEqual({ dismissed: 1 })
})

it('handles close-before-show and error-after-show without resurrecting retired entries', async () => {
  const api = createNotificationsApi()
  const closed = api.dispatch({ source: 'test', notificationId: 'closed-early' })
  const early = latest()
  early.close()
  early.dispatchEvent(new Event('show'))
  expect(await closed).toEqual({
    delivered: false,
    browserAccepted: false,
    reason: 'browser-error'
  })
  const shown = api.dispatch({ source: 'test', notificationId: 'error-late' })
  const late = latest()
  late.dispatchEvent(new Event('show'))
  late.dispatchEvent(new Event('error'))
  late.dispatchEvent(new Event('show'))
  expect(await shown).toEqual({ delivered: false, browserAccepted: true })
  expect(late.closed).toBe(true)
  expect(await api.dismiss(['closed-early', 'error-late'])).toEqual({ dismissed: 0 })
  expect(vi.getTimerCount()).toBe(0)
})

it('releases all pending instances under burst eviction without leaving acceptance timers', async () => {
  const api = createNotificationsApi()
  const pending = Array.from({ length: 53 }, (_, index) =>
    api.dispatch({ source: 'test', notificationId: String(index), paneKey: 'burst' })
  )
  expect(BrowserNotification.instances.slice(0, 3).every((item) => item.closed)).toBe(true)
  expect(await api.dismiss([], ['burst'])).toEqual({ dismissed: 50 })
  expect(await Promise.all(pending)).toEqual(
    Array.from({ length: 53 }, () => ({
      delivered: false,
      browserAccepted: false,
      reason: 'browser-error'
    }))
  )
  expect(vi.getTimerCount()).toBe(0)
})

it('rechecks revoked permission and preference changes without consuming a new cooldown', async () => {
  const api = createNotificationsApi()
  BrowserNotification.permission = 'denied'
  expect(await api.dispatch(request)).toMatchObject({ reason: 'permission-denied' })
  BrowserNotification.permission = 'granted'
  expect(await accept(api)).toMatchObject({ browserAccepted: true })
  await vi.advanceTimersByTimeAsync(4999)
  expect(await api.dispatch(request)).toMatchObject({ reason: 'cooldown' })
  settings.notifications.enabled = false
  await vi.advanceTimersByTimeAsync(1)
  expect(await api.dispatch(request)).toMatchObject({ reason: 'disabled' })
  settings.notifications.enabled = true
  BrowserNotification.permission = 'default'
  expect(await api.dispatch(request)).toMatchObject({ reason: 'permission-default' })
  BrowserNotification.permission = 'granted'
  expect(await accept(api)).toMatchObject({ browserAccepted: true })
  expect(BrowserNotification.instances).toHaveLength(2)
  expect(BrowserNotification.requestPermission).not.toHaveBeenCalled()
})

it('keeps structured news across epoch and session changes and accepts a later covering read', async () => {
  const api = createNotificationsApi()
  const pending = api.dispatch({
    source: 'test',
    notificationId: 'precise',
    paneKey: 'pane',
    structuredOrigin: {
      scope: {
        executionHostId: 'local',
        wslDistro: null,
        workspaceId: 'workspace',
        workspaceKind: 'folder'
      },
      sessionId: 'session',
      cause: { kind: 'completion', requestId: 'turn' },
      journalCursor: { epoch: 'current', sequence: 5 }
    }
  })
  latest().dispatchEvent(new Event('show'))
  await pending
  expect(
    await api.dismiss(
      ['precise'],
      ['pane'],
      [
        { paneKey: 'pane', sessionId: 'session', observedCursor: { epoch: 'old', sequence: 999 } },
        { paneKey: 'pane', sessionId: 'other', observedCursor: { epoch: 'current', sequence: 999 } }
      ]
    )
  ).toEqual({ dismissed: 0 })
  expect(
    await api.dismiss(
      [],
      [],
      [
        {
          paneKey: 'pane',
          sessionId: 'session',
          observedCursor: { epoch: 'current', sequence: 4 }
        },
        { paneKey: 'pane', sessionId: 'session', observedCursor: { epoch: 'current', sequence: 5 } }
      ]
    )
  ).toEqual({ dismissed: 1 })
})

it('keeps newer structured news until a covering subject read even when its ID is requested', async () => {
  const api = createNotificationsApi()
  const origin: StructuredAttentionOrigin = {
    scope: {
      executionHostId: 'local',
      wslDistro: null,
      workspaceId: 'workspace',
      workspaceKind: 'folder'
    },
    sessionId: 'session',
    cause: { kind: 'completion', requestId: 'turn' },
    journalCursor: { epoch: 'epoch', sequence: 5 }
  }
  const pending = api.dispatch({
    source: 'test',
    notificationId: 'news',
    paneKey: 'pane',
    structuredOrigin: origin
  })
  latest().dispatchEvent(new Event('show'))
  await pending
  expect(await api.dismiss(['news'], ['pane'])).toEqual({ dismissed: 0 })
  expect(
    await api.dismiss(
      ['news'],
      ['pane'],
      [{ paneKey: 'pane', sessionId: 'session', observedCursor: { epoch: 'epoch', sequence: 4 } }]
    )
  ).toEqual({ dismissed: 0 })
  expect(
    await api.dismiss(
      [],
      [],
      [{ paneKey: 'other', sessionId: 'session', observedCursor: { epoch: 'epoch', sequence: 5 } }]
    )
  ).toEqual({ dismissed: 0 })
  expect(
    await api.dismiss(
      [],
      [],
      [{ paneKey: 'pane', sessionId: 'session', observedCursor: { epoch: 'epoch', sequence: 5 } }]
    )
  ).toEqual({ dismissed: 1 })
})
