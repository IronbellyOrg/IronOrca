import type { PreloadApi } from '../../../../../preload/api-types'
import { getDefaultWorkspaceSession } from '../../../../../shared/orca-profiles/constants'
import {
  LOCAL_EXECUTION_HOST_ID,
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type {
  WorkspaceSessionPatch,
  WorkspaceSessionState
<<<<<<< HEAD:src/renderer/src/web/preload-api/web-workspace-session-api.ts
} from '../../../../shared/workspace-session-state-types'
import {
  sanitizeWebRuntimeWorkspaceSession,
  webFloatingWorkspaceSlice
} from '../web-workspace-session'
import { readLocalWebUIState } from './web-preferences-store'
import { requireActiveEnvironmentOrNull } from './web-runtime-session'
import { SESSION_STORAGE_KEY, readJson, writeJson } from './web-storage'
=======
} from '../../../../../shared/workspace-session/workspace-session-state-types'
import { sanitizeWebRuntimeWorkspaceSession } from './web-workspace-session'
import { readLocalWebUIState } from '../preferences/web-ui-state'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'
import { SESSION_STORAGE_KEY, readJson, writeJson } from '../web-storage'
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/renderer/src/web/preload-api/workspaces/web-workspace-session-api.ts

export function sessionStorageKeyForHost(hostId?: string | null): string {
  const resolved = normalizeExecutionHostId(hostId) ?? LOCAL_EXECUTION_HOST_ID
  return resolved === LOCAL_EXECUTION_HOST_ID
    ? SESSION_STORAGE_KEY
    : `${SESSION_STORAGE_KEY}.${resolved}`
}

/** Boot from written host partitions, not the repo catalog: folder-only targets have no repo row. */
export function listStoredWorkspaceSessionHostIds(): ExecutionHostId[] {
  const hostIds = new Set<ExecutionHostId>([LOCAL_EXECUTION_HOST_ID])
  const prefix = `${SESSION_STORAGE_KEY}.`
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index)
    if (!key?.startsWith(prefix)) {
      continue
    }
    const hostId = normalizeExecutionHostId(key.slice(prefix.length))
    if (hostId) {
      hostIds.add(hostId)
    }
  }
  return [...hostIds]
}

export function getStoredWorkspaceSession(hostId?: string | null): WorkspaceSessionState {
  const resolvedHostId = normalizeExecutionHostId(hostId) ?? LOCAL_EXECUTION_HOST_ID
  if (resolvedHostId !== LOCAL_EXECUTION_HOST_ID) {
    return sanitizeWebRuntimeWorkspaceSession(
      readJson(sessionStorageKeyForHost(resolvedHostId), getDefaultWorkspaceSession())
    )
  }
  const localSession = sanitizeWebRuntimeWorkspaceSession(
    readJson(SESSION_STORAGE_KEY, getDefaultWorkspaceSession())
  )
  if (!requireActiveEnvironmentOrNull()) {
    return localSession
  }
  const ui = readLocalWebUIState()
  // Why: replaying browser-local terminal handles first creates stale remote PTYs; mirror host session-tabs instead.
  // The floating workspace is the exception: the host mirror skips it, so its tabs come from
  // browser storage (already stripped of terminal handles by the sanitizer).
  return sanitizeWebRuntimeWorkspaceSession({
    ...getDefaultWorkspaceSession(),
    activeRepoId: ui.lastActiveRepoId,
    activeWorktreeId: ui.lastActiveWorktreeId,
    lastVisitedAtByWorktreeId: localSession.lastVisitedAtByWorktreeId,
    ...webFloatingWorkspaceSlice(localSession)
  })
}

export function createWebWorkspaceSessionApi(): Partial<PreloadApi> {
  return {
    session: {
      // Mirrors desktop bridge: non-local hosts persist under a host-suffixed key so their sessions stay isolated from local.
      get: (hostId) => Promise.resolve(getStoredWorkspaceSession(hostId)),
      listHostIds: () => Promise.resolve(listStoredWorkspaceSessionHostIds()),
      set: async (session, hostId) => {
        writeJson(sessionStorageKeyForHost(hostId), sanitizeWebRuntimeWorkspaceSession(session))
      },
      patch: async (patch: WorkspaceSessionPatch, hostId) => {
        writeJson(
          sessionStorageKeyForHost(hostId),
          sanitizeWebRuntimeWorkspaceSession({
            ...getStoredWorkspaceSession(hostId),
            ...patch
          })
        )
      },
      // Why a no-op: web closes reach the host through its session-tab and terminal close RPCs.
      closeTerminalSurface: async () => {},
      // localStorage writes synchronously, so there is no deferred web flush.
      flush: async () => {},
      // No local snapshot store: host-run panes read theirs from the host (host-terminal-scrollback-hydration).
      readTerminalScrollback: async () => null
    }
  }
}
