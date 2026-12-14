// aidev02 fork test (kept behavior: loopback-bind)
import { describe, expect, it } from 'vitest'
import { orcadServeArgs, serveOptionArgs } from './orcad-serve-argv'

describe('serve option argv carries the bind flag (aidev02 loopback-bind)', () => {
  it.each(['127.0.0.1', '::1'])('serializes the bind %s in both argv forms', (bind) => {
    expect(serveOptionArgs({ bind }, '--serve-')).toEqual(['--serve-bind', bind])
    expect(serveOptionArgs({ bind }, '--')).toEqual(['--bind', bind])
  })

  it.each([undefined, null])('writes no bind flag when the bind is %s', (bind) => {
    expect(serveOptionArgs({ bind, json: true }, '--serve-')).toEqual(['--serve-json'])
  })

  it('keeps the bind among the other serve options in a fixed order', () => {
    const args = serveOptionArgs(
      { json: true, port: '6768', bind: '::1', noPairing: true },
      '--serve-'
    )
    expect(args).toEqual([
      '--serve-json',
      '--serve-port',
      '6768',
      '--serve-bind',
      '::1',
      '--serve-no-pairing'
    ])
  })
})

describe('orcad serve argv carries the bind exactly once (aidev02 loopback-bind)', () => {
  it('binds every interface only when the caller pinned no bind', () => {
    expect(orcadServeArgs({})).toEqual(['--bind', '0.0.0.0'])
    expect(orcadServeArgs({ bind: null })).toEqual(['--bind', '0.0.0.0'])
  })

  it.each(['127.0.0.1', '::1'])('uses the pinned bind %s and writes no second --bind', (bind) => {
    const args = orcadServeArgs({ bind, json: true, port: '6768' })
    expect(args).toEqual(['--bind', bind, '--json', '--port', '6768'])
    expect(args.filter((arg) => arg === '--bind')).toHaveLength(1)
  })

  it('lets a pinned bind win over the bind host the tests pass in', () => {
    expect(orcadServeArgs({}, undefined, '127.0.0.1')).toEqual(['--bind', '127.0.0.1'])
    expect(orcadServeArgs({ bind: '::1' }, undefined, '127.0.0.1')).toEqual(['--bind', '::1'])
  })

  it('puts the web client root after the serve options', () => {
    expect(orcadServeArgs({ bind: '::1' }, '/app/web')).toEqual([
      '--bind',
      '::1',
      '--web-client-root',
      '/app/web'
    ])
  })
})
