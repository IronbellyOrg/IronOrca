<<<<<<< HEAD:src/renderer/src/lib/agent-hibernation-planner.ts
import type { AgentStatusEntry } from '../../../shared/agent-status-types'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/constants'
import type { TerminalTab } from '../../../shared/terminal-tab-types'
import { parsePaneKey } from '../../../shared/stable-pane-id'
=======
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/renderer/src/lib/agent-session/hibernation/agent-hibernation-planner.ts
import {
  getEligiblePane,
  getEntryTabId,
  hasUnsettledOrUnknownDispatch,
  toRuntimePtyId,
  type CoordinatorHold,
  type EligiblePane
} from './agent-hibernation-pane-eligibility'
import type { AgentHibernationPlannerSnapshot } from './agent-hibernation-planner-snapshot'
import { ownWorkspaceEntries } from '@/lib/workspace/ownership/own-workspace-entries'

export const DEFAULT_AGENT_HIBERNATION_IDLE_MS = 30 * 60 * 1000
export const MIN_AGENT_HIBERNATION_IDLE_MS = 60 * 1000
export const MAX_AGENT_HIBERNATION_IDLE_MS = 24 * 60 * 60 * 1000

export type AgentHibernationCandidate = {
  id: string
  worktreeId: string
  paneKey: string
  tabId: string
  leafId: string
  paneKeys: string[]
  targetPtyIds: string[]
  expectedRuntimePtyIds: string[]
  signature: string
}

export function getEffectiveAgentHibernationIdleMs(value: unknown): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_AGENT_HIBERNATION_IDLE_MS &&
    value <= MAX_AGENT_HIBERNATION_IDLE_MS
    ? value
    : DEFAULT_AGENT_HIBERNATION_IDLE_MS
}

function getLivePtyIdsForTab(
  tab: TerminalTab,
  ptyIdsByTabId: Record<string, string[] | undefined>,
  runtimeLivePtyIdsByWorktreeId: Record<string, string[] | undefined> | undefined,
  runtimeLivenessRequired: boolean
): string[] {
  const ids = new Set<string>()
  for (const id of runtimeLivePtyIdsByWorktreeId?.[tab.worktreeId] ?? []) {
    if (typeof id === 'string' && id.length > 0) {
      ids.add(toRuntimePtyId(id))
    }
  }
  if (!runtimeLivenessRequired) {
    for (const id of ptyIdsByTabId[tab.id] ?? []) {
      if (typeof id === 'string' && id.length > 0) {
        ids.add(toRuntimePtyId(id))
      }
    }
  }
  return [...ids]
}

function signatureFor(worktreeId: string, panes: EligiblePane[]): string {
  const parts = panes
    .slice()
    .sort((a, b) => a.paneKey.localeCompare(b.paneKey))
    .map(
      (pane) =>
        // Ignore repaint-driven updatedAt so consecutive ticks can match; compare agent kind and full resume identity instead.
        `${pane.paneKey}:${pane.ptyId}:${pane.runtimePtyId}:${pane.agentType}:${pane.providerSessionKey}:${pane.providerSessionId}:${pane.providerTranscriptPath}:${pane.state}:${pane.stateStartedAt}:${pane.effectiveIdleStart}:${pane.inputAt}`
    )
  return `${worktreeId}|${parts.join('|')}`
}

function candidateIdFor(worktreeId: string, paneKey: string): string {
  return `${worktreeId}|${paneKey}`
}

function getAgentEntriesByTabId(
  agentStatusByPaneKey: AgentHibernationPlannerSnapshot['agentStatusByPaneKey']
): Map<string, AgentStatusEntry[]> {
  const entriesByTabId = new Map<string, AgentStatusEntry[]>()
  for (const entry of Array.from(agentStatusByPaneKey.values())) {
    if (!entry) {
      continue
    }
    const tabId = getEntryTabId(entry)
    if (!tabId) {
      continue
    }
    const entries = entriesByTabId.get(tabId)
    if (entries) {
      entries.push(entry)
    } else {
      entriesByTabId.set(tabId, [entry])
    }
  }
  return entriesByTabId
}

function addToList(map: Map<string, string[]>, key: string, value: string): void {
  const list = map.get(key)
  if (list) {
    list.push(value)
  } else {
    map.set(key, [value])
  }
}

// Why: a worker names its coordinator by pane key or by terminal handle, and a stored pane key can
// carry an older tab id than the live one, so a matching leaf id counts too (as the runtime
// projection treats stored and live keys).
function getCoordinatorHold(
  agentStatusByPaneKey: AgentHibernationPlannerSnapshot['agentStatusByPaneKey']
): Map<string, CoordinatorHold> {
  const entries = Object.values(agentStatusByPaneKey).filter(
    (entry): entry is AgentStatusEntry => entry !== undefined
  )
  const paneKeysByLeafId = new Map<string, string[]>()
  const paneKeysByHandle = new Map<string, string[]>()
  for (const entry of entries) {
    const leafId = parsePaneKey(entry.paneKey)?.leafId
    if (leafId) {
      addToList(paneKeysByLeafId, leafId, entry.paneKey)
    }
    if (entry.terminalHandle) {
      addToList(paneKeysByHandle, entry.terminalHandle, entry.paneKey)
    }
  }
  const holds = new Map<string, CoordinatorHold>()
  for (const worker of entries) {
    const { parentPaneKey, parentTerminalHandle } = worker.orchestration ?? {}
    const parentLeafId = parentPaneKey ? parsePaneKey(parentPaneKey)?.leafId : undefined
    const coordinatorPaneKeys = new Set([
      ...(parentPaneKey && agentStatusByPaneKey[parentPaneKey] ? [parentPaneKey] : []),
      ...(parentLeafId ? (paneKeysByLeafId.get(parentLeafId) ?? []) : []),
      ...(parentTerminalHandle ? (paneKeysByHandle.get(parentTerminalHandle) ?? []) : [])
    ])
    const stateStartedAt = Number.isFinite(worker.stateStartedAt) ? worker.stateStartedAt : 0
    for (const paneKey of coordinatorPaneKeys) {
      if (paneKey === worker.paneKey) {
        continue
      }
      const hold = holds.get(paneKey)
      holds.set(paneKey, {
        unsettled: hold?.unsettled === true || hasUnsettledOrUnknownDispatch(worker),
        lastWorkerStateStartedAt: Math.max(hold?.lastWorkerStateStartedAt ?? 0, stateStartedAt)
      })
    }
  }
  return holds
}

export function planAgentHibernationCandidates(
  snapshot: AgentHibernationPlannerSnapshot
): AgentHibernationCandidate[] {
  if (snapshot.settings?.experimentalAgentHibernation !== true) {
    return []
  }
  const idleMs = getEffectiveAgentHibernationIdleMs(snapshot.settings.agentHibernationIdleMs)
  const inUsePtyIds = new Set(snapshot.inUsePtyIds.map(toRuntimePtyId))
  const foregroundTerminalTabIds = new Set(snapshot.foregroundTerminalTabIds)
  const runtimeLivenessRequiredWorktreeIds = new Set(
    snapshot.runtimeLivenessRequiredWorktreeIds ?? []
  )
  const agentEntriesByTabId = getAgentEntriesByTabId(snapshot.agentStatusByPaneKey)
  const coordinatorHold = getCoordinatorHold(snapshot.agentStatusByPaneKey)
  const candidates: AgentHibernationCandidate[] = []
  for (const [worktreeId, tabs] of ownWorkspaceEntries(snapshot.tabsByWorktree)) {
    // Protect the foreground tab and recently left tabs individually; excluding the entire active worktree prevents reclaim there (#16211).
    if (!worktreeId || tabs.length === 0) {
      continue
    }
    // Floating terminals stay running when idle; the user must not need a hibernation resume.
    if (worktreeId === FLOATING_TERMINAL_WORKTREE_ID) {
      continue
    }
    if (
      runtimeLivenessRequiredWorktreeIds.has(worktreeId) &&
      !Object.hasOwn(snapshot.runtimeLivePtyIdsByWorktreeId ?? {}, worktreeId)
    ) {
      continue
    }
    for (const tab of tabs) {
      if (foregroundTerminalTabIds.has(tab.id)) {
        continue
      }
      const tabLivePtyIds = getLivePtyIdsForTab(
        tab,
        snapshot.ptyIdsByTabId,
        snapshot.runtimeLivePtyIdsByWorktreeId,
        runtimeLivenessRequiredWorktreeIds.has(worktreeId)
      )
      if (tabLivePtyIds.length === 0) {
        continue
      }
      const layout = snapshot.terminalLayoutsByTabId[tab.id]
      for (const entry of agentEntriesByTabId.get(tab.id) ?? []) {
        const eligible = getEligiblePane({
          entry,
          coordinatorHold,
          tab,
          layout,
          livePtyIds: new Set(tabLivePtyIds),
          sleepingAgentSessionsByPaneKey: snapshot.sleepingAgentSessionsByPaneKey,
          lastTerminalInputAtByPaneKey: snapshot.lastTerminalInputAtByPaneKey,
          attentionByPtyId: snapshot.attentionByWorktreeId?.[worktreeId] ?? {},
          foregroundTerminalLastSeenAtByTabId: snapshot.foregroundTerminalLastSeenAtByTabId,
          ptyBindingFirstSeenAtByPaneKey: snapshot.ptyBindingFirstSeenAtByPaneKey ?? {},
          boundaryResolvedAtByPaneKey: snapshot.boundaryResolvedAtByPaneKey ?? {},
          inUsePtyIds,
          now: snapshot.now,
          idleMs
        })
        if (eligible) {
          candidates.push({
            id: candidateIdFor(worktreeId, eligible.paneKey),
            worktreeId,
            paneKey: eligible.paneKey,
            tabId: eligible.tabId,
            leafId: eligible.leafId,
            paneKeys: [eligible.paneKey],
            targetPtyIds: [eligible.ptyId],
            expectedRuntimePtyIds: [eligible.runtimePtyId],
            signature: signatureFor(worktreeId, [eligible])
          })
        }
      }
    }
  }
  return candidates.sort(
    (a, b) => a.worktreeId.localeCompare(b.worktreeId) || a.paneKey.localeCompare(b.paneKey)
  )
}
