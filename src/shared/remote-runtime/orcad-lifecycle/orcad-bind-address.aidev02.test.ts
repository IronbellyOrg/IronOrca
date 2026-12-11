// aidev02 fork test (kept behavior: loopback-bind)
import { describe, expect, it } from 'vitest'
import {
  ORCAD_LOOPBACK_BIND_HOST,
  OrcadBindAddressError,
  resolveOrcadBindHost
} from './orcad-bind-address'

describe('serve bind resolution pins a literal IP (aidev02 loopback-bind)', () => {
  it.each(['127.0.0.1', '::1', '0.0.0.0', '2001:db8::1'])(
    'keeps the literal IP %s as given',
    (ip) => {
      expect(resolveOrcadBindHost(ip)).toBe(ip)
    }
  )

  it('falls back to loopback, never to every interface, when no bind is given', () => {
    expect(resolveOrcadBindHost(undefined)).toBe(ORCAD_LOOPBACK_BIND_HOST)
    expect(ORCAD_LOOPBACK_BIND_HOST).toBe('127.0.0.1')
  })

  // UPSTREAM (orcad-bind-address.ts:21-23): the fork refused localhost; upstream maps it to a literal.
  it('maps localhost to the literal loopback IP instead of passing the name on', () => {
    expect(resolveOrcadBindHost('localhost')).toBe('127.0.0.1')
  })

  // UPSTREAM (orcad-bind-address.ts:17): the fork refused blanks around a literal; upstream trims.
  it.each([
    [' 127.0.0.1 ', '127.0.0.1'],
    ['  ::1', '::1'],
    [' localhost ', '127.0.0.1']
  ])('trims blanks around %j and still returns a literal IP', (padded, expected) => {
    expect(resolveOrcadBindHost(padded)).toBe(expected)
  })

  it.each([
    'https://127.0.0.1',
    '127.0.0.1:6768',
    '[::1]',
    'false',
    '999.0.0.1',
    '127.0.0.1/8',
    'example.com'
  ])('refuses %j because it is not a literal IP', (value) => {
    expect(() => resolveOrcadBindHost(value)).toThrow(OrcadBindAddressError)
    expect(() => resolveOrcadBindHost(value)).toThrow(/--bind expects a literal IP address/)
  })

  it.each(['', ' ', '\t'])('refuses the blank value %j', (value) => {
    expect(() => resolveOrcadBindHost(value)).toThrow(/--bind expects an address/)
  })

  it('refuses a scoped IPv6 address', () => {
    expect(() => resolveOrcadBindHost('fe80::1%eth0')).toThrow(/scoped IPv6/)
  })
})
