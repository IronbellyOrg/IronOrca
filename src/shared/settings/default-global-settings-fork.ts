import type { GlobalSettings } from './global-settings-types'

/**
 * aidev02: the defaults the fork adds on top of upstream's. They sit here, not in
 * default-global-settings.ts, so that upstream's file stays under the 300-line limit and a merge
 * never touches the fork's lines. Spread it after DEFAULT_EXPERIMENTAL_SETTINGS: it overrides them.
 */
export function getForkDefaultSettings(): Pick<
  GlobalSettings,
  | 'aiVaultSearch'
  | 'experimentalAgentHibernation'
  | 'agentHibernationDefaultedOn'
  | 'experimentalAgentDashboardPopout'
> {
  return {
    // Session search on for new profiles; a stored object (even off) replaces this whole value on load.
    aiVaultSearch: { enabled: true, historyDays: 15 },
    // Why: Agent sleep ships on for new profiles; the marker keeps the one-time conversion of a saved
    // false (the old default) from running again on a profile that already has the new default.
    experimentalAgentHibernation: true,
    agentHibernationDefaultedOn: true,
    experimentalAgentDashboardPopout: true
  }
}
