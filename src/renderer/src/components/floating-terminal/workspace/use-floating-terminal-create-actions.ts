import { toast } from 'sonner'
<<<<<<< HEAD
import { resolveGroupTabFromVisibleId } from '@/components/tab-group/workspace-model/tab-group-visible-id'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import { createUntitledMarkdownFileWithTemplateSelection } from '@/lib/editor/file-operations/create-untitled-markdown'
import { ensureClientCreationActionAllowed } from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import { openDocumentInFloatingWorkspace } from '@/components/floating-terminal/workspace/open-document-in-floating-workspace'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { getWebFloatingRuntimeOwner } from '@/lib/workspace/ownership/terminal-worktree-route'
=======
>>>>>>> 9e391d93703592dabfb638e4a057bd48c2c52d3e
import { translate } from '@/i18n/i18n'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { useAppStore } from '@/store/index'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { openDocumentInFloatingWorkspace } from './open-document-in-floating-workspace'

const focusedFloatingGroupId = (): string | undefined =>
  useAppStore.getState().activeGroupIdByWorktree[FLOATING_TERMINAL_WORKTREE_ID]

<<<<<<< HEAD
type FloatingTerminalCreateActionsInput = Pick<
  FloatingTerminalPanelStoreState,
  | 'activateTab'
  | 'setActiveTab'
  | 'createTab'
  | 'createBrowserTab'
  | 'browserDefaultUrl'
  | 'openFile'
> &
  Pick<FloatingWorkspaceChromeModel, 'activeGroup' | 'groupTabs'> &
  Pick<FloatingTerminalPanelLocalState, 'markdownCwd'>

export function useFloatingTerminalCreateActions({
  activateTab,
  setActiveTab,
  createTab,
  createBrowserTab,
  browserDefaultUrl,
  openFile,
  activeGroup,
  groupTabs,
  markdownCwd
}: FloatingTerminalCreateActionsInput) {
  const activateFloatingItem = useCallback(
    (visibleId: string) => {
      const item = resolveGroupTabFromVisibleId(groupTabs, visibleId)
      if (!item) {
        return
      }
      activateTab(item.id)
      if (item.contentType === 'terminal') {
        setActiveTab(item.entityId)
        focusTerminalTabSurface(item.entityId)
      } else if (item.contentType === 'browser') {
        const workspace = useAppStore
          .getState()
          .browserTabsByWorktree[FLOATING_TERMINAL_WORKTREE_ID]?.find(
            (tab) => tab.id === item.entityId
          )
        if (workspace?.activePageId && window.api?.browser) {
          void window.api.browser.notifyActiveTabChanged({ browserPageId: workspace.activePageId })
        }
      }
    },
    [activateTab, groupTabs, setActiveTab]
  )

  const createFloatingTerminalTab = useCallback(
    (shellOverride?: string) => {
      const tabId = createBrowserUuid()
      createTab(FLOATING_TERMINAL_WORKTREE_ID, activeGroup?.id, shellOverride, { id: tabId })
      focusTerminalTabSurface(tabId)
    },
    [activeGroup, createTab]
  )

  const createFloatingBrowserTab = useCallback(() => {
    if (!ensureClientCreationActionAllowed(FLOATING_TERMINAL_WORKTREE_ID, 'managed-browser')) {
      return
    }
    const url = browserDefaultUrl ?? 'about:blank'
    createBrowserTab(FLOATING_TERMINAL_WORKTREE_ID, url, {
      title: translate(
        'auto.components.floating.terminal.FloatingTerminalPanel.8b14ba6c17',
        'New Browser Tab'
      ),
      focusAddressBar: true,
      targetGroupId: activeGroup?.id,
      browserRuntimeEnvironmentId: null
    })
  }, [activeGroup, browserDefaultUrl, createBrowserTab])

  const createFloatingMarkdownTab = useCallback(() => {
    void (async () => {
      try {
        // Why: '' means the directory was not resolved (web: server not answering yet); ask again
        // so a click after it recovers works without remounting the panel.
        const directory = markdownCwd || (await window.api.app.getFloatingMarkdownDirectory())
        if (!directory) {
          // Why: an unresolved notes directory used to make this a silent no-op on web.
          toast.error(
            translate(
              'auto.components.floating.terminal.FloatingTerminalPanel.notes-directory-unavailable',
              'The floating notes directory is not available yet. Try again in a moment.'
            )
          )
          return
        }
        // Web: notes live on the paired runtime (Electron: null, stays local).
        const runtimeEnvironmentId = getWebFloatingRuntimeOwner()
        const fileInfo = await createUntitledMarkdownFileWithTemplateSelection(
          directory,
          FLOATING_TERMINAL_WORKTREE_ID,
          getConnectionId(FLOATING_TERMINAL_WORKTREE_ID) ?? undefined,
          runtimeEnvironmentId
            ? { kind: 'environment', environmentId: runtimeEnvironmentId }
            : LOCAL_TARGET
        )
        if (!fileInfo) {
          return
        }
        openFile(runtimeEnvironmentId ? { ...fileInfo, runtimeEnvironmentId } : fileInfo, {
          preview: false,
          targetGroupId: activeGroup?.id,
          // Why: a null owner hint would contradict the paired owner and fail the file open.
          suppressActiveRuntimeFallback: !runtimeEnvironmentId
        })
      } catch (error) {
        toast.error(
          extractIpcErrorMessage(
            error,
            translate(
              'components.toastFallbacks.markdownCreateFailed',
              'Failed to create untitled markdown file.'
            )
          )
        )
      }
    })()
  }, [activeGroup, markdownCwd, openFile])

  const openFloatingMarkdownTab = useCallback(() => {
=======
/** Floating creation goes through the shared workspace commands in the focused floating group; an empty
 *  panel has none, so the floating ID stands in for it. */
export const floatingTerminalCreateActions = {
  createFloatingTerminalTab: (): void => {
    void openNewTerminalTabInWorkspace(
      useAppStore.getState,
      FLOATING_TERMINAL_WORKTREE_ID,
      focusedFloatingGroupId()
    )
  },
  createFloatingBrowserTab: (): void => {
    void useAppStore
      .getState()
      .openNewBrowserTabInActiveWorkspace(focusedFloatingGroupId() ?? FLOATING_TERMINAL_WORKTREE_ID)
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : String(error))
      })
  },
  createFloatingMarkdownTab: (): void => {
    void useAppStore
      .getState()
      .openNewMarkdownInActiveWorkspace(focusedFloatingGroupId() ?? FLOATING_TERMINAL_WORKTREE_ID)
  },
  openFloatingMarkdownTab: (groupId?: string): void => {
>>>>>>> 9e391d93703592dabfb638e4a057bd48c2c52d3e
    void (async () => {
      try {
        const document = await window.api.app.pickFloatingMarkdownDocument()
        if (document) {
          openDocumentInFloatingWorkspace(useAppStore.getState().openFile, document, {
            targetGroupId: groupId ?? focusedFloatingGroupId()
          })
        }
      } catch (error) {
        toast.error(
          extractIpcErrorMessage(
            error,
            translate(
              'components.toastFallbacks.markdownOpenFailed',
              'Failed to open markdown file.'
            )
          )
        )
      }
    })()
  }
}

export type FloatingTerminalCreateActions = typeof floatingTerminalCreateActions
