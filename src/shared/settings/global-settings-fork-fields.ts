import type { GlobalSettingsBase as UpstreamGlobalSettingsBase } from './global-settings-base'

/**
 * aidev02: the fork's own settings fields. They sit here, not in global-settings-types.ts, so that
 * upstream's file stays under the 300-line limit and a merge never touches the fork's lines.
 */
export type GlobalSettingsBase = UpstreamGlobalSettingsBase & {
  /** One-shot guard for the default-on rollout of Agent sleep: a saved false from the old default flips on once; a later explicit false sticks. */
  agentHibernationDefaultedOn?: boolean
}
