import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { getDefaultWorkspaceSession } from '../../../../../shared/orca-profiles/constants'
import { withoutLayoutSessionFields } from '../../../../../shared/workspace-layout/persistence/workspace-layout-beside'
import type { WorkspaceSessionState } from '../../../../../shared/workspace-session/workspace-session-state-types'
import { windowLayoutCopies } from '../../../lib/workspace/persistence/window-layout-copy-state'
import { getStorageMarker, removeStorageMarker, setStorageMarker } from '../web-storage'
import {
  sanitizeWebRuntimeWorkspaceSession,
  webFloatingWorkspaceSlice
} from './web-workspace-session'

export const FLOATING_LAYOUT_STORAGE_KEY = 'orca.web.floatingWorkspaceLayout.v1'

// Why: main owns the browser partition's layout, so every save reaches the session API without tabs;
// the window's own layout copy is the only place the floating workspace's tabs still exist.
// Last writer wins: nothing is held between calls, so a window that saves after another one
// writes its own record. A full browser storage makes setStorageMarker throw and the save with it.
export function persistWebFloatingLayout(incoming: WorkspaceSessionState): void {
  const copy = windowLayoutCopies.get(LOCAL_EXECUTION_HOST_ID)
  if (!copy) {
    return
  }
  // Layout fields come from the copy only: the saved layout would otherwise win and a closed tab return.
  const slice = webFloatingWorkspaceSlice({
    ...getDefaultWorkspaceSession(),
    ...withoutLayoutSessionFields(incoming),
    ...copy
  })
  const text = JSON.stringify({ slice })
  if (getStorageMarker(FLOATING_LAYOUT_STORAGE_KEY) !== text) {
    setStorageMarker(FLOATING_LAYOUT_STORAGE_KEY, text)
  }
}

function readSavedSlice(): Partial<WorkspaceSessionState> | null {
  const text = getStorageMarker(FLOATING_LAYOUT_STORAGE_KEY)
  if (text === null) {
    return null
  }
  let saved: { slice?: Partial<WorkspaceSessionState> } | null
  try {
    saved = JSON.parse(text)
  } catch {
    saved = null
  }
  if (saved && typeof saved.slice === 'object' && saved.slice !== null) {
    return saved.slice
  }
  removeStorageMarker(FLOATING_LAYOUT_STORAGE_KEY)
  return null
}

/** The stored session with the floating workspace's tabs taken from the saved slice, when there is one. */
export function sanitizeWebSessionWithFloatingLayout(
  stored: WorkspaceSessionState
): WorkspaceSessionState {
  const slice = readSavedSlice()
  if (!slice) {
    return sanitizeWebRuntimeWorkspaceSession(stored)
  }
  return {
    // Why: without its layout fields the stored session has no floating entries, so the saved slice alone supplies them.
    ...sanitizeWebRuntimeWorkspaceSession(withoutLayoutSessionFields(stored)),
    ...webFloatingWorkspaceSlice({ ...getDefaultWorkspaceSession(), ...slice })
  }
}
