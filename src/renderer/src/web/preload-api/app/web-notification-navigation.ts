import type { PreloadApi } from '../../../../../preload/api-types'
import type { NotificationDispatchRequest } from '../../../../../shared/notifications/notification-settings-types'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { isFloatingWorkspaceId } from '../../../../../shared/workspace/identity/floating-workspace-worktree'
import { isMirroredTerminalOfAnotherEnvironment } from '@/runtime/web-session-tabs-sync/identity/mirror-row-ownership'
import { hostWorktreeTarget } from '../../../../../shared/worktree/host-qualified-identity'
import { parsePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { structuredAgentSessionPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import { selectWorkspaceByHostTarget } from '@/store/workspaces/selection/workspace-host-target'
import { isCurrentKnownPaneKey } from '@/components/terminal-pane/notifications/terminal-notification-liveness'
import { revealWorkspaceSurface } from '@/lib/workspace/activation/workspace-surface-reveal'
import { webRuntimeState } from '../../runtime/client/web-runtime-session'

type TerminalListener = Parameters<PreloadApi['ui']['onFocusTerminal']>[0]
type EditorListener = Parameters<PreloadApi['ui']['onFocusEditorTab']>[0]
const terminalListeners = new Set<TerminalListener>()
const editorListeners = new Set<EditorListener>()

export function subscribeNotificationTerminalFocus(listener: TerminalListener): () => void {
  terminalListeners.add(listener)
  return () => {
    terminalListeners.delete(listener)
  }
}

export function subscribeNotificationEditorFocus(listener: EditorListener): () => void {
  editorListeners.add(listener)
  return () => {
    editorListeners.delete(listener)
  }
}

function workspaceIdentity(
  state: AppState,
  workspaceId: string,
  executionHost?: ExecutionHostId,
  tabId?: string
): string | null {
  if (isFloatingWorkspaceId(workspaceId)) {
    const terminal = state.tabsByWorktree[workspaceId]?.find((tab) => tab.id === tabId)
    const tab = state.unifiedTabsByWorktree[workspaceId]?.find((tab) => tab.id === tabId)
    const host = parseExecutionHostId(executionHost)
    const environmentId =
      host?.kind === 'runtime' ? host.environmentId : webRuntimeState.activeEnvironment?.id
    if (
      (!terminal && !tab) ||
      (executionHost && tab?.executionHostId && tab.executionHostId !== executionHost) ||
      (terminal &&
        environmentId &&
        isMirroredTerminalOfAnotherEnvironment(state, terminal, environmentId))
    ) {
      return null
    }
    return JSON.stringify([workspaceId, tab?.executionHostId])
  }
  if (executionHost) {
    const row = selectWorkspaceByHostTarget(
      state,
      hostWorktreeTarget({ id: workspaceId, hostId: executionHost })
    )
    return row
      ? JSON.stringify([row.path, row.hostId, row.runtimeOwnerEnvironmentId, row.instanceId])
      : null
  }
  const worktrees = Object.values(selectWorktreesByRepo(state))
    .flat()
    .filter((row) => row.id === workspaceId)
  const folders = selectFolderWorkspaces(state).filter((row) => `folder:${row.id}` === workspaceId)
  return worktrees.length + folders.length === 1
    ? JSON.stringify([
        worktrees.map((row) => [
          row.path,
          row.hostId,
          row.runtimeOwnerEnvironmentId,
          row.instanceId
        ]),
        folders.map((row) => [row.executionHostId, row.connectionId, row.projectGroupId])
      ])
    : null
}

/** Capture bindings, not mutable titles or tab objects, before the alert outlives its session. */
export function captureNotificationNavigation(request: NotificationDispatchRequest): () => void {
  const environmentId = webRuntimeState.activeEnvironment?.id
  const workspaceId = request.worktreeId
  const executionHost = request.workspaceExecutionHostId ?? request.executionHost
  const hasUnknownWorkspaceHost = request.workspaceExecutionHostId === null
  const paneKey = request.paneKey
  const pane = paneKey ? parsePaneKey(paneKey) : null
  const structured = request.surface === 'agent-session'
  const initial = useAppStore.getState()
  const chat =
    workspaceId && pane
      ? initial.unifiedTabsByWorktree[workspaceId]?.find(
          (tab) =>
            tab.id === pane.tabId &&
            tab.contentType === 'agent-session' &&
            structuredAgentSessionPaneKey(tab.id, tab.entityId) === paneKey
        )
      : undefined
  const sessionId = chat?.entityId
  const chatHost = chat?.executionHostId
  const terminal =
    workspaceId && pane
      ? initial.tabsByWorktree[workspaceId]?.find((tab) => tab.id === pane.tabId)
      : undefined
  const originalWorkspace = workspaceId
    ? workspaceIdentity(initial, workspaceId, executionHost, pane?.tabId)
    : null
  const leafBindings = pane ? initial.terminalLayoutsByTabId[pane.tabId]?.ptyIdsByLeafId : undefined
  const ptyId = pane ? (leafBindings ? leafBindings[pane.leafId] : terminal?.ptyId) : undefined
  const hadLeafBindings = Boolean(leafBindings)
  let clicked = false
  return () => {
    if (clicked) {
      return
    }
    clicked = true
    try {
      window.focus()
    } catch {
      /* Browser policy may refuse focus. */
    }
    if (
      hasUnknownWorkspaceHost ||
      !environmentId ||
      environmentId !== webRuntimeState.activeEnvironment?.id ||
      !workspaceId ||
      !pane
    ) {
      return
    }
    const state = useAppStore.getState()
    if (
      !originalWorkspace ||
      workspaceIdentity(state, workspaceId, executionHost, pane.tabId) !== originalWorkspace
    ) {
      return
    }
    if (structured && sessionId) {
      const current = state.unifiedTabsByWorktree[workspaceId]?.find((tab) => tab.id === pane.tabId)
      if (
        current?.contentType === 'agent-session' &&
        current.entityId === sessionId &&
        current.executionHostId === chatHost &&
        structuredAgentSessionPaneKey(current.id, current.entityId) === paneKey
      ) {
        for (const listener of editorListeners) {
          if (executionHost && !isFloatingWorkspaceId(workspaceId)) {
            state.setActiveWorktree(workspaceId, executionHost)
          }
          listener({ tabId: current.id, worktreeId: workspaceId, userInitiated: true })
        }
        return
      }
    } else if (
      !structured &&
      ptyId &&
      paneKey &&
      isCurrentKnownPaneKey(state, workspaceId, paneKey)
    ) {
      const current = state.tabsByWorktree[workspaceId]?.find((tab) => tab.id === pane.tabId)
      const currentBindings = state.terminalLayoutsByTabId[pane.tabId]?.ptyIdsByLeafId
      const currentPtyId =
        hadLeafBindings || currentBindings ? currentBindings?.[pane.leafId] : current?.ptyId
      if (currentPtyId === ptyId) {
        for (const listener of terminalListeners) {
          if (executionHost && !isFloatingWorkspaceId(workspaceId)) {
            state.setActiveWorktree(workspaceId, executionHost)
          }
          listener({ tabId: pane.tabId, worktreeId: workspaceId, leafId: pane.leafId })
        }
        return
      }
    }
    if (structured ? Boolean(sessionId) : Boolean(ptyId)) {
      if (executionHost && !isFloatingWorkspaceId(workspaceId)) {
        state.setActiveWorktree(workspaceId, executionHost)
      }
      revealWorkspaceSurface(useAppStore.getState(), workspaceId)
    }
  }
}
