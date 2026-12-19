import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import {
  anchorFloatingTerminalPanelBounds,
  clampFloatingTerminalBounds,
  getMaximizedFloatingTerminalBounds,
  persistFloatingTerminalPanelBounds,
  resolveFloatingTerminalPanelBounds,
  shouldReconcileFloatingTerminalPanelBounds,
  type FloatingTerminalPanelBounds,
  type FloatingTerminalPanelCommittedBounds
} from './floating-terminal-panel-bounds'
import { areFloatingTerminalPanelCommittedBoundsEqual } from './floating-terminal-panel-initial-bounds'
import type { FloatingTerminalPanelLocalState } from '../state/use-floating-terminal-panel-local-state'
import type { FloatingTerminalPanelStoreState } from '../state/use-floating-terminal-panel-store-state'

type FloatingTerminalPanelGeometryInput = Pick<
  FloatingTerminalPanelLocalState,
  | 'boundsSourceRef'
  | 'committedBoundsRef'
  | 'setBounds'
  | 'maximized'
  | 'stagedBoundsRef'
  | 'lastPersistedBoundsRef'
> &
  Pick<
    FloatingTerminalPanelStoreState,
    'floatingTerminalCwd' | 'setFloatingWorkspacePath' | 'runtimeEnvironmentKey'
  > & {
    needsTerminalCwd: boolean
  }

export function useFloatingTerminalPanelGeometry({
  boundsSourceRef,
  committedBoundsRef,
  setBounds,
  maximized,
  stagedBoundsRef,
  lastPersistedBoundsRef,
  setFloatingWorkspacePath,
  floatingTerminalCwd,
<<<<<<< HEAD
  runtimeEnvironmentKey,
  needsTerminalCwd,
  needsMarkdownCwd
=======
  needsTerminalCwd
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
}: FloatingTerminalPanelGeometryInput) {
  const persistUserBounds = useCallback(
    (nextBounds: FloatingTerminalPanelCommittedBounds): void => {
      if (
        areFloatingTerminalPanelCommittedBoundsEqual(lastPersistedBoundsRef.current, nextBounds)
      ) {
        return
      }
      lastPersistedBoundsRef.current = nextBounds
      persistFloatingTerminalPanelBounds(nextBounds)
    },
    [lastPersistedBoundsRef]
  )

  const previewUserBounds = useCallback(
    (nextBounds: FloatingTerminalPanelBounds): void => {
      const clampedBounds = clampFloatingTerminalBounds(nextBounds)
      stagedBoundsRef.current = clampedBounds
      setBounds(clampedBounds)
    },
    [setBounds, stagedBoundsRef]
  )

  const commitUserBounds = useCallback(
    (nextBounds: FloatingTerminalPanelBounds | null = stagedBoundsRef.current): void => {
      if (!nextBounds) {
        return
      }
      const clampedBounds = clampFloatingTerminalBounds(nextBounds)
      stagedBoundsRef.current = null
      setBounds(clampedBounds)
      const anchoredBounds = anchorFloatingTerminalPanelBounds(clampedBounds)
      if (!anchoredBounds) {
        return
      }
      committedBoundsRef.current = anchoredBounds
      boundsSourceRef.current = 'user'
      persistUserBounds(anchoredBounds)
    },
    [boundsSourceRef, committedBoundsRef, persistUserBounds, setBounds, stagedBoundsRef]
  )

  const reconcileBounds = useCallback((): void => {
    if (maximized) {
      setBounds(getMaximizedFloatingTerminalBounds())
      return
    }
    setBounds((currentBounds) => {
      const source = boundsSourceRef.current
      if (!shouldReconcileFloatingTerminalPanelBounds(source)) {
        return currentBounds
      }
      return resolveFloatingTerminalPanelBounds(committedBoundsRef.current, source)
    })
  }, [boundsSourceRef, committedBoundsRef, maximized, setBounds])

  useLayoutEffect(() => {
    reconcileBounds()
  }, [reconcileBounds])

  useEffect(() => {
    const handleResize = (): void => reconcileBounds()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [reconcileBounds])

  // Latch resolved and in-flight directory lookups so rapid open/close cycles never overlap, repeat, or publish stale results.
<<<<<<< HEAD
  // aidev02: the web client resolves both directories on the paired runtime, unknown until the
  // environment is, so the runtime environment is part of the latch identity (desktop: constant).
  const cwdRequestKey = `${runtimeEnvironmentKey}\0${floatingTerminalCwd}`
  const latestCwdRequestRef = useRef<string>(cwdRequestKey)
  const loadedCwdRequestRef = useRef<string | undefined>(undefined)
  const inFlightCwdRequestRef = useRef<string | undefined>(undefined)
  const latestRuntimeKeyRef = useRef<string>(runtimeEnvironmentKey)
  const markdownCwdLoadedKeyRef = useRef<string | undefined>(undefined)
  const markdownCwdInFlightKeyRef = useRef<string | undefined>(undefined)
=======
  const latestCwdSettingRef = useRef<string>(floatingTerminalCwd)
  const loadedCwdSettingRef = useRef<string | undefined>(undefined)
  const inFlightCwdSettingRef = useRef<string | undefined>(undefined)
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    latestCwdRequestRef.current = cwdRequestKey
    // Drop a previously published cwd if its setting or runtime changed while resolution is deferred.
    if (
      loadedCwdRequestRef.current !== undefined &&
      loadedCwdRequestRef.current !== cwdRequestKey
    ) {
      loadedCwdRequestRef.current = undefined
      setFloatingWorkspacePath(null)
    }
    if (
      !needsTerminalCwd ||
      loadedCwdRequestRef.current === cwdRequestKey ||
      inFlightCwdRequestRef.current === cwdRequestKey
    ) {
      return
    }
    const requestKey = cwdRequestKey
    inFlightCwdRequestRef.current = requestKey
    void window.api.app
      .getFloatingTerminalCwd({ path: floatingTerminalCwd })
      .then((nextCwd) => {
        if (inFlightCwdRequestRef.current === requestKey) {
          inFlightCwdRequestRef.current = undefined
        }
        if (mountedRef.current && latestCwdRequestRef.current === requestKey) {
          loadedCwdRequestRef.current = requestKey
          // Publish the resolved directory once for every floating-workspace consumer, including row creation.
          setFloatingWorkspacePath(nextCwd)
        }
      })
      .catch(() => {
        // Keep the previous directory: a failed resolve must not become an unhandled rejection.
        if (inFlightCwdRequestRef.current === requestKey) {
          inFlightCwdRequestRef.current = undefined
        }
      })
  }, [cwdRequestKey, floatingTerminalCwd, needsTerminalCwd, setFloatingWorkspacePath])

<<<<<<< HEAD
  useEffect(() => {
    latestRuntimeKeyRef.current = runtimeEnvironmentKey
    if (
      !needsMarkdownCwd ||
      markdownCwdLoadedKeyRef.current === runtimeEnvironmentKey ||
      markdownCwdInFlightKeyRef.current === runtimeEnvironmentKey
    ) {
      return
    }
    const requestKey = runtimeEnvironmentKey
    markdownCwdInFlightKeyRef.current = requestKey
    void window.api.app
      .getFloatingMarkdownDirectory()
      .then((nextMarkdownCwd) => {
        if (markdownCwdInFlightKeyRef.current === requestKey) {
          markdownCwdInFlightKeyRef.current = undefined
        }
        if (mountedRef.current && latestRuntimeKeyRef.current === requestKey) {
          markdownCwdLoadedKeyRef.current = requestKey
          setMarkdownCwd(nextMarkdownCwd)
        }
      })
      .catch(() => {
        // Keep the previous directory: a failed resolve must not become an unhandled rejection.
        if (markdownCwdInFlightKeyRef.current === requestKey) {
          markdownCwdInFlightKeyRef.current = undefined
        }
      })
  }, [needsMarkdownCwd, runtimeEnvironmentKey, setMarkdownCwd])

=======
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
  return { previewUserBounds, commitUserBounds }
}
