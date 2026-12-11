// aidev02 fork test (kept behavior: loopback-bind)
import { describe, expect, it } from 'vitest'
import { getServeFlagTypoError, getServeOptionValidationError } from './serve-option-validation'

const validOptions = {
  noPairing: false,
  mobilePairing: false,
  recipeJson: false,
  projectRoot: null
}

// UPSTREAM moved the literal-IP check to resolveOrcadBindHost (orcad-bind-address.ts:29-34), which
// runs before this validation on both entry paths, so validation only ever sees a resolved literal.
describe('serve option validation accepts a resolved bind (aidev02 loopback-bind)', () => {
  it.each(['127.0.0.1', '::1', '0.0.0.0', '2001:db8::1'])(
    'reports no error for the literal bind %s',
    (bind) => {
      expect(getServeOptionValidationError({ ...validOptions, bind })).toBeNull()
    }
  )

  it.each([undefined, null])('reports no error when the bind is %s', (bind) => {
    expect(getServeOptionValidationError({ ...validOptions, bind })).toBeNull()
  })
})

describe('serve flag typo guard covers the bind flags (aidev02 loopback-bind)', () => {
  it.each(['--bind', '--serve-bind'])('accepts the exact flag %s and skips its value', (flag) => {
    expect(getServeFlagTypoError([flag, '127.0.0.1'])).toBeNull()
    expect(getServeFlagTypoError([flag, '::1'])).toBeNull()
    expect(getServeFlagTypoError([`${flag}=::1`])).toBeNull()
  })

  it.each(['--bnd', '--bindd', '--serve-bnd', '--serve-bindd'])(
    'refuses the typo %s and names the bind flag it was meant to be',
    (flag) => {
      expect(getServeFlagTypoError([flag, '127.0.0.1'])).toMatch(
        /Unknown flag .*Did you mean --(?:serve-)?bind\?/
      )
    }
  )

  it('does not read a typo after the -- terminator', () => {
    expect(getServeFlagTypoError(['--serve', '--', '--bnd', '127.0.0.1'])).toBeNull()
  })
})
