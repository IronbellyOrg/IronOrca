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
  | 'setMarkdownCwd'
> &
<<<<<<< HEAD:src/renderer/src/components/floating-terminal/use-floating-terminal-panel-geometry.ts
  Pick<
    FloatingTerminalPanelStoreState,
    'floatingTerminalCwd' | 'setFloatingWorkspacePath' | 'runtimeEnvironmentKey'
  >
=======
  Pick<FloatingTerminalPanelStoreState, 'floatingTerminalCwd' | 'setFloatingWorkspacePath'> & {
    needsTerminalCwd: boolean
    needsMarkdownCwd: boolean
  }
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/renderer/src/components/floating-terminal/geometry/use-floating-terminal-panel-geometry.ts

export function useFloatingTerminalPanelGeometry({
  boundsSourceRef,
  committedBoundsRef,
  setBounds,
  maximized,
  stagedBoundsRef,
  lastPersistedBoundsRef,
  setFloatingWorkspacePath,
  setMarkdownCwd,
  floatingTerminalCwd,
<<<<<<< HEAD:src/renderer/src/components/floating-terminal/use-floating-terminal-panel-geometry.ts
  runtimeEnvironmentKey
=======
  needsTerminalCwd,
  needsMarkdownCwd
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/renderer/src/components/floating-terminal/geometry/use-floating-terminal-panel-geometry.ts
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
  const latestCwdSettingRef = useRef<string>(floatingTerminalCwd)
  const loadedCwdSettingRef = useRef<string | undefined>(undefined)
  const inFlightCwdSettingRef = useRef<string | undefined>(undefined)
  const markdownCwdLoadedRef = useRef(false)
  const markdownCwdInFlightRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
<<<<<<< HEAD:src/renderer/src/components/floating-terminal/use-floating-terminal-panel-geometry.ts
    let cancelled = false
    void window.api.app
      .getFloatingTerminalCwd({ path: floatingTerminalCwd })
      .then((nextCwd) => {
        if (!cancelled) {
          // Publish the resolved directory once for every floating-workspace consumer, including row creation.
          setFloatingWorkspacePath(nextCwd)
        }
      })
      .catch(() => {
        // Keep the previous directory: a failed resolve must not become an unhandled rejection.
      })
    return () => {
      cancelled = true
    }
    // runtimeEnvironmentKey re-runs the resolve once the runtime environment is known (web client).
  }, [floatingTerminalCwd, runtimeEnvironmentKey, setFloatingWorkspacePath])

  useEffect(() => {
    let cancelled = false
    void window.api.app
      .getFloatingMarkdownDirectory()
      .then((nextMarkdownCwd) => {
        if (!cancelled) {
          setMarkdownCwd(nextMarkdownCwd)
        }
      })
      .catch(() => {
        // Keep the previous directory: a failed resolve must not become an unhandled rejection.
      })
    return () => {
      cancelled = true
    }
    // runtimeEnvironmentKey: on web the notes directory comes from the paired runtime, so resolve
    // again once that environment is known (same as the terminal cwd above).
  }, [runtimeEnvironmentKey, setMarkdownCwd])
=======
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    latestCwdSettingRef.current = floatingTerminalCwd
    // Drop a previously published cwd if its setting changed while resolution is deferred.
    if (
      loadedCwdSettingRef.current !== undefined &&
      loadedCwdSettingRef.current !== floatingTerminalCwd
    ) {
      loadedCwdSettingRef.current = undefined
      setFloatingWorkspacePath(null)
    }
    if (
      !needsTerminalCwd ||
      loadedCwdSettingRef.current === floatingTerminalCwd ||
      inFlightCwdSettingRef.current === floatingTerminalCwd
    ) {
      return
    }
    const requestedSetting = floatingTerminalCwd
    inFlightCwdSettingRef.current = requestedSetting
    void window.api.app.getFloatingTerminalCwd({ path: requestedSetting }).then((nextCwd) => {
      if (inFlightCwdSettingRef.current === requestedSetting) {
        inFlightCwdSettingRef.current = undefined
      }
      if (mountedRef.current && latestCwdSettingRef.current === requestedSetting) {
        loadedCwdSettingRef.current = requestedSetting
        // Publish the resolved directory once for every floating-workspace consumer, including row creation.
        setFloatingWorkspacePath(nextCwd)
      }
    })
  }, [floatingTerminalCwd, needsTerminalCwd, setFloatingWorkspacePath])

  useEffect(() => {
    if (!needsMarkdownCwd || markdownCwdLoadedRef.current || markdownCwdInFlightRef.current) {
      return
    }
    markdownCwdInFlightRef.current = true
    void window.api.app.getFloatingMarkdownDirectory().then((nextMarkdownCwd) => {
      markdownCwdInFlightRef.current = false
      if (mountedRef.current) {
        markdownCwdLoadedRef.current = true
        setMarkdownCwd(nextMarkdownCwd)
      }
    })
  }, [needsMarkdownCwd, setMarkdownCwd])
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/renderer/src/components/floating-terminal/geometry/use-floating-terminal-panel-geometry.ts

  return { previewUserBounds, commitUserBounds }
}
