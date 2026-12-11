// aidev02 fork test (kept behavior: loopback-bind)
import { describe, expect, it } from 'vitest'
import { normalizeServeModeArgv } from './serve-mode-argv'
import { getServeOptions } from './serve-options'

const APP = '/AppRun'
const NOT_A_LITERAL_IP = ['https://127.0.0.1', '127.0.0.1:6768', '[::1]', 'false', 'example.com']

describe('serve options parse the bind flags (aidev02 loopback-bind)', () => {
  it.each(['--bind', '--serve-bind'])('parses both forms of %s for a literal IP', (flag) => {
    for (const bind of ['127.0.0.1', '::1']) {
      for (const valueArgs of [[flag, bind], [`${flag}=${bind}`]]) {
        const argv = [APP, '--serve', ...valueArgs]
        expect(getServeOptions(argv).bind).toBe(bind)
        expect(getServeOptions(normalizeServeModeArgv(argv)).bind).toBe(bind)
      }
    }
  })

  // UPSTREAM (serve-options.ts:116 calls resolveOrcadBindHost): the fork refused both of these.
  it.each(['--bind', '--serve-bind'])('maps localhost and trims blanks for %s', (flag) => {
    expect(getServeOptions([APP, '--serve', `${flag}=localhost`]).bind).toBe('127.0.0.1')
    expect(getServeOptions([APP, '--serve', flag, ' localhost ']).bind).toBe('127.0.0.1')
    expect(getServeOptions([APP, '--serve', `${flag}= ::1 `]).bind).toBe('::1')
  })

  it.each(['--bind', '--serve-bind'])('refuses a missing value for %s', (flag) => {
    for (const valueArgs of [[flag], [`${flag}=`], [flag, ''], [flag, '--json'], [flag, '--']]) {
      expect(() => getServeOptions([APP, '--serve', ...valueArgs])).toThrow(
        /Missing value for --serve-bind/
      )
    }
  })

  it.each(['--bind', '--serve-bind'])('refuses a non-literal value for %s', (flag) => {
    for (const value of NOT_A_LITERAL_IP) {
      for (const valueArgs of [[flag, value], [`${flag}=${value}`]]) {
        const argv = [APP, '--serve', ...valueArgs]
        expect(() => getServeOptions(argv)).toThrow(/--bind expects a literal IP address/)
      }
    }
    for (const valueArgs of [[flag, ' '], [`${flag}= `]]) {
      const argv = [APP, '--serve', ...valueArgs]
      expect(() => getServeOptions(argv)).toThrow(/--bind expects an address/)
    }
    const scoped = [APP, '--serve', `${flag}=fe80::1%eth0`]
    expect(() => getServeOptions(scoped)).toThrow(/scoped IPv6/)
  })

  it('leaves bind out when it is omitted or only appears after the terminator', () => {
    expect(getServeOptions([APP, '--serve'])).not.toHaveProperty('bind')
    expect(getServeOptions([APP, '--serve', '--', '--bind=bad'])).not.toHaveProperty('bind')
  })

  it('uses the last occurrence of the bind flags, and a missing last value throws', () => {
    const lastSpelledServeBind = [APP, '--serve', '--bind=127.0.0.1', '--serve-bind=::1']
    expect(getServeOptions(lastSpelledServeBind).bind).toBe('::1')
    const lastSpelledBind = [APP, '--serve', '--serve-bind=::1', '--bind=127.0.0.1']
    expect(getServeOptions(lastSpelledBind).bind).toBe('127.0.0.1')
    const lastMissing = [APP, '--serve', '--bind=127.0.0.1', '--serve-bind']
    expect(() => getServeOptions(lastMissing)).toThrow(/Missing value/)
  })

  it.each(['--bnd', '--serve-bnd'])('refuses the bind typo %s', (flag) => {
    const argv = normalizeServeModeArgv([APP, 'serve', flag, '127.0.0.1'])
    expect(() => getServeOptions(argv)).toThrow(/Unknown flag/)
  })
})

describe('serve options parse bind through the direct entry (aidev02 loopback-bind)', () => {
  const direct = (mode: string, ...args: string[]): string[] =>
    normalizeServeModeArgv(['/opt/orca/orca-ide', mode, ...args])

  it.each(['serve', '--serve'])('keeps the bind value through the direct %s entry', (mode) => {
    for (const bind of ['127.0.0.1', '::1']) {
      for (const args of [['--bind', bind], [`--bind=${bind}`]]) {
        expect(getServeOptions(direct(mode, ...args)).bind).toBe(bind)
      }
    }
    // UPSTREAM (orcad-bind-address.ts:21-23): the fork refused localhost here.
    expect(getServeOptions(direct(mode, '--bind=localhost')).bind).toBe('127.0.0.1')
  })

  it.each(['serve', '--serve'])('refuses an unusable bind through the direct %s entry', (mode) => {
    for (const args of [['--bind'], ['--bind='], ['--bnd=127.0.0.1'], ['--bind=example.com']]) {
      expect(() => getServeOptions(direct(mode, ...args))).toThrow()
    }
  })

  it.each(['serve', '--serve'])('leaves bind out of the direct %s entry when omitted', (mode) => {
    expect(getServeOptions(direct(mode))).not.toHaveProperty('bind')
  })
})
