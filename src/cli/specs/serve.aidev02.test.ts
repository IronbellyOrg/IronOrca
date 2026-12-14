// aidev02 fork test (kept behavior: loopback-bind)
import { describe, expect, it } from 'vitest'
import { parseArgs, validateCommandAndFlags } from '../arguments/args'
import { COMMAND_SPECS } from './index'
import { SERVE_COMMAND_SPECS } from './serve'

function serveSpec(path: string) {
  const spec = SERVE_COMMAND_SPECS.find((candidate) => candidate.path.join(' ') === path)
  if (!spec) {
    throw new Error(`No command spec for: ${path}`)
  }
  return spec
}

function parseServe(...args: string[]) {
  const paths = COMMAND_SPECS.map((spec) => spec.path)
  return parseArgs(['serve', ...args], paths, COMMAND_SPECS)
}

describe('serve usage text names the bind flag (aidev02 loopback-bind)', () => {
  // UPSTREAM wording (serve.ts:9): `<ip>`; the fork wrote `<literal-IP>`.
  it('lists --bind <ip> in the serve usage and allows the flag', () => {
    const spec = serveSpec('serve')
    expect(spec.usage).toContain('[--bind <ip>]')
    expect(spec.allowedFlags).toContain('bind')
  })

  it('tells the reader that --bind takes a literal IP', () => {
    const notes = serveSpec('serve').notes?.join('\n') ?? ''
    expect(notes).toContain('--bind controls the interface the runtime listens on')
    expect(notes).toContain('it accepts a literal IP such as 127.0.0.1')
  })

  it('lists --bind <ip> for the service install and allows the flag', () => {
    const spec = serveSpec('serve service install')
    expect(spec.usage).toContain('[--bind <ip>]')
    expect(spec.allowedFlags).toContain('bind')
  })
})

describe('serve command line reads the bind flag (aidev02 loopback-bind)', () => {
  it.each(['127.0.0.1', '::1'])('reads --bind and --bind= with the literal IP %s', (bind) => {
    for (const args of [['--bind', bind], [`--bind=${bind}`]]) {
      const parsed = parseServe(...args, '--json')
      expect(parsed.commandPath).toEqual(['serve'])
      expect(parsed.flags.get('bind')).toBe(bind)
      expect(() => validateCommandAndFlags(COMMAND_SPECS, parsed)).not.toThrow()
    }
  })

  it('refuses the typo --bnd as an unknown flag', () => {
    const parsed = parseServe('--bnd=127.0.0.1')
    expect(() => validateCommandAndFlags(COMMAND_SPECS, parsed)).toThrow(
      /Unknown flag --bnd for command: serve/
    )
  })
})
