// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { SerializeAddon } from '@xterm/addon-serialize'
import { Terminal } from '@xterm/headless'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { captureTerminalShutdownLayout } from './terminal-shutdown-layout-capture'

vi.mock('@/lib/pane-manager/terminal-output/pane-terminal-output-scheduler', () => ({
  flushTerminalOutput: () => {}
}))

const LEAF_ID = '11111111-1111-4111-8111-111111111111'
const SESSION_BUFFER_BYTE_CAP = 512 * 1024
// Upstream seeds a deep buffer at this many rows and allows this many probes after it.
const SEED_ROWS = 4_096
const MAX_PASSES = 1 + 4
const PLAIN_ROW = 'plain log line '.repeat(4)

const terminals: Terminal[] = []

afterEach(() => {
  for (const terminal of terminals.splice(0)) {
    terminal.dispose()
  }
})

describe('aidev02 park-time capture at the shipped 25,000-row scrollback', () => {
  it('serializes a bounded number of passes and keeps a tail near the byte cap', async () => {
    // The fork ships 25,000 rows; the park must not serialize rows the byte cap then drops.
    const scrollback = getDefaultSettings('/tmp').terminalScrollbackRows
    expect(scrollback).toBe(25_000)
    const terminal = new Terminal({ cols: 120, rows: 40, scrollback, allowProposedApi: true })
    terminals.push(terminal)
    const addon = new SerializeAddon()
    terminal.loadAddon(addon)
    const rowCount = scrollback + 40
    const lines = Array.from({ length: rowCount }, (_, index) => `${PLAIN_ROW}${index}`)
    await new Promise<void>((resolve) => terminal.write(lines.join('\r\n'), resolve))

    const requests: number[] = []
    const serializeAddon = {
      serialize: (options?: { scrollback?: number }) => {
        requests.push(options?.scrollback ?? -1)
        return addon.serialize(options)
      }
    }
    const pane = { id: 1, leafId: LEAF_ID, terminal, serializeAddon }
    const layout = captureTerminalShutdownLayout({
      manager: { getPanes: () => [pane] },
      paneTransports: new Map(),
      existingLayout: {
        root: { type: 'leaf', leafId: LEAF_ID },
        activeLeafId: LEAF_ID,
        expandedLeafId: null
      }
    })

    expect(requests.length).toBeLessThanOrEqual(MAX_PASSES)
    expect(requests[0]).toBeLessThanOrEqual(SEED_ROWS)
    const buffer = layout.buffersByLeafId?.[LEAF_ID] ?? ''
    const bytes = new TextEncoder().encode(buffer).length
    expect(bytes).toBeLessThanOrEqual(SESSION_BUFFER_BYTE_CAP)
    expect(bytes).toBeGreaterThan(471_000)
    expect(buffer).toContain(`${PLAIN_ROW}${rowCount - 1}`)
  })
})
