import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { runProcessSync } from '@orca/process-host'
import {
  runSummary,
  summarizeScan
} from '../../.github/ironorca/secret-scan/summarize-scan-findings.mjs'

const SUMMARIZER = '.github/ironorca/secret-scan/summarize-scan-findings.mjs'
// Built at run time so this file holds no token-shaped literal for the secret scan to flag.
const FAKE = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_')

const gitleaksReport = JSON.stringify([
  {
    RuleID: 'github-pat',
    File: 'src/a.ts',
    StartLine: 12,
    Secret: FAKE,
    Match: `token = "${FAKE}"`
  }
])
const trufflehogReport = `${JSON.stringify({
  DetectorName: 'Github',
  Raw: FAKE,
  RawV2: FAKE,
  Redacted: FAKE,
  SourceMetadata: { Data: { Filesystem: { file: 'src/b.ts', line: 3 } } }
})}\n`
const clean = {
  gitleaks: { exitCode: 0, reportText: '[]' },
  trufflehog: { exitCode: 0, reportText: '' }
}
const findings = {
  gitleaks: { exitCode: 2, reportText: gitleaksReport },
  trufflehog: { exitCode: 183, reportText: trufflehogReport }
}

let scratch

beforeAll(() => {
  scratch = mkdtempSync(path.join(tmpdir(), 'ironorca-secret-scan-summary-'))
})

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true })
})

const text = (result) => result.lines.join('\n')

describe('secret scan summary decisions', () => {
  it('never prints a matched value, only location, rule and a redacted form', () => {
    const output = text(summarizeScan({ mode: 'report', ...findings }))
    expect(output).not.toContain(FAKE)
    expect(output).not.toContain('A1b2C3d4')
    expect(output).toContain('github-pat at src/a.ts:12 [redacted, 40 characters]')
    expect(output).toContain('Github at src/b.ts:3 [redacted, 40 characters]')
  })

  it('passes a clean scan in both modes', () => {
    for (const mode of ['report', 'block']) {
      const result = summarizeScan({ mode, ...clean })
      expect(result.exitCode).toBe(0)
      expect(text(result)).toContain('Secret scan passed')
    }
  })

  it('passes findings in report mode and fails them in block mode', () => {
    expect(summarizeScan({ mode: 'report', ...findings }).exitCode).toBe(0)
    const blocked = summarizeScan({ mode: 'block', ...findings })
    expect(blocked.exitCode).toBe(1)
    expect(text(blocked)).toContain('PROBLEM block mode: 2 finding(s) fail the scan')
  })

  it.each([
    [
      'a crashed Gitleaks',
      { gitleaks: { exitCode: 1, reportText: '[]' }, trufflehog: clean.trufflehog },
      'gitleaks: unexpected exit code 1'
    ],
    [
      'a timed out TruffleHog',
      { gitleaks: clean.gitleaks, trufflehog: { exitCode: 124, reportText: '' } },
      'trufflehog: unexpected exit code 124'
    ],
    [
      'an unknown exit code',
      { gitleaks: { exitCode: 3, reportText: '[]' }, trufflehog: clean.trufflehog },
      'gitleaks: unexpected exit code 3'
    ],
    [
      'a missing exit code',
      { gitleaks: { exitCode: Number.NaN, reportText: '[]' }, trufflehog: clean.trufflehog },
      'gitleaks: unexpected exit code NaN'
    ],
    [
      'a missing Gitleaks report',
      { gitleaks: { exitCode: 0, reportText: null }, trufflehog: clean.trufflehog },
      'gitleaks: the report file is missing'
    ],
    [
      'a missing TruffleHog report',
      { gitleaks: clean.gitleaks, trufflehog: { exitCode: 0, reportText: null } },
      'trufflehog: the report file is missing'
    ],
    [
      'an unreadable report',
      { gitleaks: { exitCode: 0, reportText: 'not json' }, trufflehog: clean.trufflehog },
      'gitleaks: the report cannot be read'
    ],
    [
      'findings exit code with an empty report',
      { gitleaks: { exitCode: 2, reportText: '[]' }, trufflehog: clean.trufflehog },
      'the exit code reports findings but the report holds none'
    ],
    [
      'a clean exit code with findings in the report',
      { gitleaks: { exitCode: 0, reportText: gitleaksReport }, trufflehog: clean.trufflehog },
      'the exit code reports a clean scan but the report holds findings'
    ]
  ])('fails in report mode for %s', (_name, scan, message) => {
    const result = summarizeScan({ mode: 'report', ...scan })
    expect(result.exitCode).toBe(1)
    expect(text(result)).toContain(message)
  })

  it('refuses an unknown mode', () => {
    expect(() => summarizeScan({ mode: 'off', ...clean })).toThrow(
      'secret_scan.mode must be report or block'
    )
  })

  it('neutralizes workflow commands and control characters in file names', () => {
    const report = JSON.stringify([
      { RuleID: 'r', File: 'x\n::error::boom', StartLine: 1, Secret: 'v' }
    ])
    const output = text(
      summarizeScan({
        mode: 'report',
        gitleaks: { exitCode: 2, reportText: report },
        trufflehog: clean.trufflehog
      })
    )
    expect(output).not.toMatch(/^::/m)
    expect(output).toContain('x?: :error: :boom')
  })
})

describe('secret scan summary command line', () => {
  const write = (name, content) => {
    const file = path.join(scratch, name)
    writeFileSync(file, content)
    return file
  }
  const args = (registerMode, extra = []) => {
    const register = write(
      `register-${registerMode}.yml`,
      `secret_scan:\n  mode: ${registerMode}\n`
    )
    return [
      '--register',
      register,
      '--gitleaks-report',
      write('gitleaks.json', gitleaksReport),
      '--gitleaks-exit',
      '2',
      '--trufflehog-report',
      write('trufflehog.jsonl', trufflehogReport),
      '--trufflehog-exit',
      '183',
      ...extra
    ]
  }

  it('reads the mode from the register and writes the job summary without the value', () => {
    const summary = path.join(scratch, 'summary.md')
    const report = runSummary(args('report', ['--summary-file', summary]), parse)
    expect(report.exitCode).toBe(0)
    expect(readFileSync(summary, 'utf8')).not.toContain(FAKE)
    expect(readFileSync(summary, 'utf8')).toContain('```text')
    expect(runSummary(args('block'), parse).exitCode).toBe(1)
  })

  it('treats an empty exit code argument as a fault, not as a clean scan', () => {
    const argv = args('report')
    argv[argv.indexOf('--gitleaks-exit') + 1] = ''
    const result = runSummary(argv, parse)
    expect(result.exitCode).toBe(1)
    expect(text(result)).toContain('gitleaks: unexpected exit code NaN')
  })

  it('fails when a report file does not exist', () => {
    const argv = args('report')
    argv[argv.indexOf('--trufflehog-report') + 1] = path.join(scratch, 'does-not-exist')
    const result = runSummary(argv, parse)
    expect(result.exitCode).toBe(1)
    expect(text(result)).toContain('trufflehog: the report file is missing')
  })

  it('exits 2 without a YAML parser and for a bad register or option', () => {
    expect(runSummary(args('report'), undefined).exitCode).toBe(2)
    expect(runSummary(['--bogus', 'x'], parse).exitCode).toBe(2)
    expect(runSummary(args('off'), parse).exitCode).toBe(2)
  })

  it('runs under the pinned Bun and exits 2 under plain Node', () => {
    const viaBun = runProcessSync({
      program: 'bun',
      args: [SUMMARIZER, ...args('report')],
      timeoutMs: 20_000
    })
    expect(viaBun.code, viaBun.stderr).toBe(0)
    expect(viaBun.stdout).not.toContain(FAKE)
    const viaNode = runProcessSync({
      program: 'node',
      args: [SUMMARIZER, ...args('report')],
      timeoutMs: 20_000
    })
    expect(viaNode.code).toBe(2)
    expect(viaNode.stdout).toContain('Bun.YAML is missing')
  })
})
