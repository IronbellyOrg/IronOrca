// aidev02 fork test (kept behavior: loopback-bind)
import { describe, expect, it } from 'vitest'
import { findServeSubcommandIndex, normalizeServeModeArgv } from './serve-mode-argv'

describe('serve mode argv keeps a --bind value intact (aidev02 loopback-bind)', () => {
  it.each(['127.0.0.1', '::1'])('rewrites direct and mixed bind argv for %s', (host) => {
    const expected = ['app', '--serve', '--serve-bind', host]
    for (const mode of ['serve', '--serve']) {
      expect(normalizeServeModeArgv(['app', mode, '--bind', host])).toEqual(expected)
      expect(normalizeServeModeArgv(['app', mode, `--bind=${host}`])).toEqual(expected)
    }
    expect(normalizeServeModeArgv(expected)).toEqual(expected)
  })

  it.each(['127.0.0.1', '::1'])('leaves a bind after the -- terminator alone for %s', (host) => {
    expect(normalizeServeModeArgv(['app', 'serve', '--', '--bind', host])).toEqual([
      'app',
      '--serve',
      '--',
      '--bind',
      host
    ])
  })

  it.each(['--bind', '--serve-bind'])('does not take a %s value as the subcommand', (flag) => {
    expect(findServeSubcommandIndex(['app', flag, 'serve'])).toBe(-1)
    expect(findServeSubcommandIndex(['app', flag, '127.0.0.1', 'serve'])).toBe(3)
  })

  it('carries a bind value named serve through the rewrite as a value', () => {
    expect(normalizeServeModeArgv(['app', 'serve', '--bind', 'serve'])).toEqual([
      'app',
      '--serve',
      '--serve-bind',
      'serve'
    ])
  })
})
