import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { getClientCreationActionPolicy } from '@/lib/workspace/creation/surface-policy/client-creation-action-policy'
import { useAppStore } from '@/store/index'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'

export function useFloatingTerminalPanelStoreState() {
  const floatingTerminalCwd = useAppStore((state) => state.settings?.floatingTerminalCwd ?? '')
  // The host-resolved floating directory; the geometry hook keeps it fresh.
  const cwd = useAppStore((state) => state.floatingWorkspacePath)
  const setFloatingWorkspacePath = useAppStore((state) => state.setFloatingWorkspacePath)
<<<<<<< HEAD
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
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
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
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
    managedBrowserCreationEnabled
  }
}

export type FloatingTerminalPanelStoreState = ReturnType<typeof useFloatingTerminalPanelStoreState>
