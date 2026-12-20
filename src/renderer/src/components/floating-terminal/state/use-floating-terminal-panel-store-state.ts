import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { getClientCreationActionPolicy } from '@/lib/workspace/creation/surface-policy/client-creation-action-policy'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { appStoreActions } from '@/store/actions'

export function useFloatingTerminalPanelStoreState() {
  const floatingTerminalCwd = useAppStoreKey(
    'settings',
    (settings) => settings?.floatingTerminalCwd ?? ''
  )
  // The host-resolved floating directory; the geometry hook keeps it fresh.
<<<<<<< HEAD
  const cwd = useAppStore((state) => state.floatingWorkspacePath)
  const setFloatingWorkspacePath = useAppStore((state) => state.setFloatingWorkspacePath)
  // Why: a re-resolve TRIGGER only. The web client resolves the directory on the paired runtime,
  // which may not be known yet on the first resolve; when the catalog fills this changes and the
  // panel asks again. A primitive string keeps the selector referentially stable.
  const runtimeEnvironmentKey = useAppStore((state) =>
    (state.runtimeEnvironments ?? []).map((environment) => environment.id).join(',')
  )
  const generatedTabTitlesEnabled = useAppStore(
    (state) => state.settings?.tabAutoGenerateTitle === true
  )
=======
  const cwd = useAppStoreKey('floatingWorkspacePath')
  const setFloatingWorkspacePath = appStoreActions.setFloatingWorkspacePath
>>>>>>> 9e391d93703592dabfb638e4a057bd48c2c52d3e
  const managedBrowserCreationEnabled = useAppStoreWithHostStatuses(
    (state, statuses) =>
      getClientCreationActionPolicy(state, FLOATING_TERMINAL_WORKTREE_ID, statuses)[
        'managed-browser'
      ].state === 'enabled'
  )

  return {
    floatingTerminalCwd,
    cwd,
    setFloatingWorkspacePath,
<<<<<<< HEAD
    runtimeEnvironmentKey,
    generatedTabTitlesEnabled,
=======
>>>>>>> 9e391d93703592dabfb638e4a057bd48c2c52d3e
    managedBrowserCreationEnabled
  }
}

export type FloatingTerminalPanelStoreState = ReturnType<typeof useFloatingTerminalPanelStoreState>
