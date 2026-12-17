import type { GlobalSettings } from '../../../shared/settings/global-settings-types'

// Each setting whose default flipped once, paired with its one-shot migration guard.
const DEFAULT_ON_MIGRATION_GUARDS = [
  ['terminalTuiScrollSensitivity', 'terminalTuiScrollSensitivityDefaultedToOne'],
  ['autoRenameBranchFromWork', 'autoRenameBranchFromWorkDefaultedOn'],
  ['pluginSystemEnabled', 'pluginSystemDefaultedOn'],
<<<<<<< HEAD
  ['nestedWorkerMaxDepth', 'nestedWorkerMaxDepthDefaultedToTwo'],
  ['experimentalAgentHibernation', 'agentHibernationDefaultedOn']
=======
  ['nestedWorkerMaxDepth', 'nestedWorkerMaxDepthDefaultedToFour'],
  ['experimentalWslHosts', 'experimentalWslHostsDefaultedOn'],
  ['nativeChatAutoContinueAfterUsageLimit', 'nativeChatAutoContinueAfterUsageLimitDefaultedOn']
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590
] as const satisfies readonly (readonly [keyof GlobalSettings, keyof GlobalSettings])[]

/** Explicit writes (or attempts to clear a guard) keep the guard set so later choices stick. */
export function stampDefaultOnMigrationGuards(
  updates: Partial<GlobalSettings>,
  sanitizedUpdates: Partial<GlobalSettings>
): void {
  for (const [setting, guard] of DEFAULT_ON_MIGRATION_GUARDS) {
    if (setting in updates || guard in updates) {
      sanitizedUpdates[guard] = true
    }
  }
}
