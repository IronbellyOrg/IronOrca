// aidev02 fork test (kept behavior: session-search)
import { describe, expect, it } from 'vitest'
import { getDefaultSettings } from '../../orca-profiles/constants'
import { resolveAiVaultSearchSettings } from './ai-vault-search-settings'

const OFF = { enabled: false, historyDays: null }

// Session search ships on for a new profile (constants.aidev02-defaults.test.ts), but the resolver's
// own fallback stays off: only a stored, explicit opt-in turns indexing on.
describe('session search resolver fallback stays off (aidev02 session-search)', () => {
  it('reads an absent key as off with no history bound', () => {
    expect(resolveAiVaultSearchSettings(undefined)).toEqual(OFF)
    expect(resolveAiVaultSearchSettings(null)).toEqual(OFF)
    expect(resolveAiVaultSearchSettings({})).toEqual(OFF)
    expect(resolveAiVaultSearchSettings({ aiVaultSearch: undefined })).toEqual(OFF)
  })

  it('reads anything that is not an explicit opt-in as off', () => {
    expect(resolveAiVaultSearchSettings({ aiVaultSearch: null })).toEqual(OFF)
    expect(resolveAiVaultSearchSettings({ aiVaultSearch: 'on' })).toEqual(OFF)
    expect(resolveAiVaultSearchSettings({ aiVaultSearch: { enabled: 'yes' } })).toEqual(OFF)
    expect(resolveAiVaultSearchSettings({ aiVaultSearch: { enabled: false } })).toEqual(OFF)
  })

  it('does not merge the shipped default into a profile that has no stored value', () => {
    const shipped = getDefaultSettings('/home/coder')
    expect(resolveAiVaultSearchSettings(shipped)).toEqual({ enabled: true, historyDays: 15 })
    expect(resolveAiVaultSearchSettings({ ...shipped, aiVaultSearch: undefined })).toEqual(OFF)
  })
})
