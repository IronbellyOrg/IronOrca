import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const REGISTER_PATH = '.github/ironorca/register.yml'
const MODES = ['report', 'block']
const LIST_LIMIT = 200
const USAGE =
  'Usage: summarize-scan-findings.mjs --gitleaks-report <file> --gitleaks-exit <code> --trufflehog-report <file> --trufflehog-exit <code> [--register <file>] [--summary-file <file>]'

// Exit codes of the pinned scanners (see artifacts/t9-scanner-contract.md): Gitleaks runs with --exit-code 2, TruffleHog with --fail.
const SCANNERS = {
  gitleaks: { clean: 0, findings: 2 },
  trufflehog: { clean: 0, findings: 183 }
}

export class ConfigError extends Error {}

// Untrusted file names must not forge runner commands, markdown or extra lines.
const printable = (text) =>
  String(text)
    .replaceAll(/\p{Cc}/gu, '?')
    .replaceAll('`', "'")
    .replaceAll('::', ': :')

const redacted = (length) => `[redacted, ${length} characters]`

function parseGitleaksReport(text) {
  const report = JSON.parse(text)
  if (!Array.isArray(report)) {
    throw new TypeError('the Gitleaks report is not a JSON array')
  }
  return report.map((item) => ({
    rule: item.RuleID,
    file: item.File,
    line: item.StartLine,
    // The matched value is measured and never printed; only its length is shown.
    length: String(item.Secret ?? '').length
  }))
}

function parseTrufflehogReport(text) {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const item = JSON.parse(line)
      const data = item.SourceMetadata?.Data ?? {}
      const place = data.Filesystem ?? data.Git ?? {}
      return {
        rule: item.DetectorName,
        file: place.file,
        line: place.line,
        commit: place.commit,
        length: String(item.Raw ?? '').length
      }
    })
}

const PARSERS = { gitleaks: parseGitleaksReport, trufflehog: parseTrufflehogReport }

function judgeScanner(name, { exitCode, reportText }) {
  const codes = SCANNERS[name]
  const problems = []
  let findings = []
  if (!Number.isInteger(exitCode) || ![codes.clean, codes.findings].includes(exitCode)) {
    problems.push(
      `${name}: unexpected exit code ${exitCode} (a crash, a timeout or a configuration error)`
    )
  }
  if (reportText === null || reportText === undefined) {
    problems.push(`${name}: the report file is missing or unreadable`)
  } else {
    try {
      findings = PARSERS[name](reportText)
    } catch (error) {
      problems.push(`${name}: the report cannot be read (${printable(error.message)})`)
    }
  }
  if (problems.length === 0) {
    if (exitCode === codes.findings && findings.length === 0) {
      problems.push(`${name}: the exit code reports findings but the report holds none`)
    }
    if (exitCode === codes.clean && findings.length > 0) {
      problems.push(`${name}: the exit code reports a clean scan but the report holds findings`)
    }
  }
  return { findings, problems }
}

// mode is "report" (findings pass, scanner faults fail) or "block" (any finding also fails).
export function summarizeScan({ mode, gitleaks, trufflehog }) {
  if (!MODES.includes(mode)) {
    throw new ConfigError(`secret_scan.mode must be report or block, not ${printable(mode)}`)
  }
  const lines = [`Secret scan summary (mode: ${mode})`]
  const problems = []
  let total = 0
  for (const [name, result] of [
    ['gitleaks', gitleaks],
    ['trufflehog', trufflehog]
  ]) {
    const judged = judgeScanner(name, result)
    problems.push(...judged.problems)
    total += judged.findings.length
    lines.push(`${name}: exit code ${result.exitCode}, ${judged.findings.length} finding(s)`)
    const perRule = new Map()
    for (const item of judged.findings) {
      perRule.set(item.rule, (perRule.get(item.rule) ?? 0) + 1)
    }
    for (const [rule, count] of perRule) {
      lines.push(`  rule ${printable(rule)}: ${count}`)
    }
    for (const item of judged.findings.slice(0, LIST_LIMIT)) {
      const commit = item.commit ? ` commit ${printable(String(item.commit).slice(0, 12))}` : ''
      lines.push(
        `  ${printable(item.rule)} at ${printable(item.file)}:${printable(item.line)}${commit} ${redacted(item.length)}`
      )
    }
    if (judged.findings.length > LIST_LIMIT) {
      lines.push(`  ... ${judged.findings.length - LIST_LIMIT} more finding(s) not listed`)
    }
  }
  for (const problem of problems) {
    lines.push(`PROBLEM ${problem}`)
  }
  if (mode === 'block' && total > 0) {
    lines.push(`PROBLEM block mode: ${total} finding(s) fail the scan`)
    problems.push('block mode findings')
  }
  lines.push(
    problems.length === 0
      ? `Secret scan passed (${total} finding(s), mode ${mode}).`
      : `Secret scan failed (${problems.length} problem(s)).`
  )
  return { exitCode: problems.length === 0 ? 0 : 1, lines, findings: total }
}

// An empty or non-numeric exit code must never read as 0 (clean).
const exitCodeOf = (text) => (/^\d+$/.test(text) ? Number(text) : Number.NaN)

function readReport(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

function parseArguments(argv) {
  const known = [
    '--gitleaks-report',
    '--gitleaks-exit',
    '--trufflehog-report',
    '--trufflehog-exit',
    '--register',
    '--summary-file'
  ]
  const options = { '--register': REGISTER_PATH }
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index]
    const value = argv[index + 1]
    if (!known.includes(flag) || value === undefined) {
      throw new ConfigError(`Unknown or incomplete option "${printable(flag)}". ${USAGE}`)
    }
    options[flag] = value
  }
  for (const required of [
    '--gitleaks-report',
    '--gitleaks-exit',
    '--trufflehog-report',
    '--trufflehog-exit'
  ]) {
    if (options[required] === undefined) {
      throw new ConfigError(`${required} is required. ${USAGE}`)
    }
  }
  return options
}

export function runSummary(argv, parseYaml) {
  try {
    if (!parseYaml) {
      throw new ConfigError('Run the summarizer with the pinned Bun runtime (Bun.YAML is missing).')
    }
    const options = parseArguments(argv)
    const registerText = readReport(options['--register'])
    if (registerText === null) {
      throw new ConfigError(`${printable(options['--register'])} is missing or unreadable.`)
    }
    const mode = parseYaml(registerText)?.secret_scan?.mode
    const result = summarizeScan({
      mode,
      gitleaks: {
        exitCode: exitCodeOf(options['--gitleaks-exit']),
        reportText: readReport(options['--gitleaks-report'])
      },
      trufflehog: {
        exitCode: exitCodeOf(options['--trufflehog-exit']),
        reportText: readReport(options['--trufflehog-report'])
      }
    })
    if (options['--summary-file']) {
      appendFileSync(options['--summary-file'], `\`\`\`text\n${result.lines.join('\n')}\n\`\`\`\n`)
    }
    return result
  } catch (error) {
    if (!(error instanceof ConfigError)) {
      throw error
    }
    return { exitCode: 2, lines: [error.message], findings: 0 }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runSummary(process.argv.slice(2), globalThis.Bun?.YAML?.parse)
  for (const line of result.lines) {
    console.log(line)
  }
  process.exitCode = result.exitCode
}
