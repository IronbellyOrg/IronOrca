import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isForkFilePath } from './fork-file-paths.mjs'
import { readWorkflowFacts } from './workflow-reader.mjs'

export const REGISTER_PATH = '.github/ironorca/register.yml'
export const BASELINE_PATH = '.github/ironorca/guard/inherited-file-baseline.json'
const SCAN_ROOTS = ['.github', 'config/scripts']
const SCHEMA = 'ironorca-register/1'
const DECISIONS = ['KEEP', 'DROP', 'ADAPT', 'OPEN']
const FORK_BRANCH = 'aidev02'
const SHA = /^[0-9a-f]{40}$/
const USAGE =
  'Usage: check-fork-boundary.mjs check [--base <sha>] [--head <ref|worktree>] | describe'

export const CHECK_NAMES = [
  'register-shape',
  'branch-placement',
  'fork-file-survival',
  'inventory',
  'inherited-unchanged',
  'baseline-unchanged',
  'fork-workflow-rules'
]

export const NOT_PROVIDED = [
  'daily or manual runs (scheduled and manual workflows run only from the default branch)',
  'merge blocking (a red check is not merge protection until the owner requires it)',
  'tracking issues',
  'runner edit-point checks',
  'runner-gate checks',
  'exposure checks',
  'GitHub-reading checks (upstream basis commit, disabled-workflow state, schedule health)',
  'the two-branch identity check',
  'full-history secret scanning in CI',
  "detection of this guard workflow's own deletion (a check cannot detect its own removal)"
]

export class ConfigError extends Error {}

const finding = (check, path, message) => ({ check, path, message })
const isInherited = (path) => path.startsWith('.github/') && !isForkFilePath(path)
const isForkWorkflow = (path) => /^\.github\/workflows\/ironorca-[^/]*\.yml$/.test(path)
const filled = (value) => typeof value === 'string' && value.trim() !== ''
const listOf = (value) => (Array.isArray(value) ? value : [])
// Untrusted file names can forge runner log commands, so control characters print as ?.
const printable = (text) => String(text).replaceAll(/\p{Cc}/gu, '?')

function git(context, args, { input, encoding = 'utf8' } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: context.cwd,
      input,
      encoding,
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      maxBuffer: 256 * 1024 * 1024
    })
  } catch (error) {
    throw new ConfigError(`git ${args[0]} failed: ${String(error.stderr ?? error.message).trim()}`)
  }
}

// A view hides whether files come from a git ref or the work tree: paths maps a path to its blob id.
export function readGitRefView(context, ref) {
  const commit = git(context, ['rev-parse', '--verify', `${ref}^{commit}`]).trim()
  // Git paths are arbitrary bytes; latin1 round-trips them, as in .github/scripts/check-root-directory-entries.mjs.
  const listing = git(
    context,
    ['ls-tree', '-r', '-z', '--full-tree', commit, '--', ...SCAN_ROOTS],
    { encoding: 'latin1' }
  )
  const paths = new Map()
  for (const record of listing.split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t')
    paths.set(record.slice(tab + 1), record.slice(0, tab).split(' ')[2])
  }
  return {
    label: `ref ${ref}`,
    paths,
    read: (path) => (paths.has(path) ? git(context, ['cat-file', 'blob', paths.get(path)]) : null)
  }
}

export function readWorkTreeView(context) {
  const listed = git(
    context,
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SCAN_ROOTS],
    { encoding: 'latin1' }
  )
  const onDisk = (path) =>
    join(
      context.cwd,
      ...path.split('/').map((part) => Buffer.from(part, 'latin1').toString('utf8'))
    )
  // A listed path missing from the work tree is a deleted file: it is left out, never a crash.
  const present = [...new Set(listed.split('\0').filter(Boolean))].filter((path) => {
    try {
      lstatSync(onDisk(path))
      return true
    } catch {
      return false
    }
  })
  const hashes =
    present.length === 0
      ? []
      : git(context, ['hash-object', '--stdin-paths'], {
          input: present.map((path) => onDisk(path)).join('\n')
        })
          .trim()
          .split('\n')
  const paths = new Map(present.map((path, index) => [path, hashes[index]]))
  return {
    label: 'the work tree',
    paths,
    read: (path) => (paths.has(path) ? readFileSync(onDisk(path), 'utf8') : null)
  }
}

function validDate(value) {
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : value
  return (
    typeof text === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
    new Date(text).toISOString().slice(0, 10) === text
  )
}

export function checkRegisterShape(register) {
  const out = []
  const need = (ok, path, message) => ok || out.push(finding('register-shape', path, message))
  need(register?.schema === SCHEMA, REGISTER_PATH, `schema must be ${SCHEMA}`)
  need(SHA.test(register?.basis?.commit ?? ''), REGISTER_PATH, 'basis.commit must be a 40-hex id')
  need(validDate(register?.basis?.read_on), REGISTER_PATH, 'basis.read_on must be a valid date')
  need(
    validDate(register?.branches?.recorded),
    REGISTER_PATH,
    'branches.recorded must be a valid date'
  )
  need(filled(register?.branches?.main), REGISTER_PATH, 'branches.main must say what main is')
  need(
    filled(register?.branches?.[FORK_BRANCH]),
    REGISTER_PATH,
    `branches.${FORK_BRANCH} must say what it is`
  )
  need(Array.isArray(register?.rows), REGISTER_PATH, 'rows must be a list')
  for (const [index, row] of listOf(register?.rows).entries()) {
    const where = filled(row?.path) ? row.path : `rows[${index}]`
    need(filled(row?.path), where, 'row has no path')
    need(
      DECISIONS.includes(row?.decision),
      where,
      `decision must be one of ${DECISIONS.join(', ')}`
    )
    need(filled(row?.qualifier) && filled(row?.reason), where, 'row needs a qualifier and a reason')
    const proposal = row?.decision === 'DROP' || row?.decision === 'ADAPT'
    need(
      proposal ? row?.state === 'proposed' : row?.state === undefined,
      where,
      proposal
        ? 'a DROP or ADAPT row must have state: proposed'
        : 'only DROP and ADAPT rows carry a state'
    )
  }
  need(Array.isArray(register?.fork_files), REGISTER_PATH, 'fork_files must be a list')
  need(
    ['report', 'block'].includes(register?.secret_scan?.mode),
    REGISTER_PATH,
    'secret_scan.mode must be report or block'
  )
  need(
    Array.isArray(register?.secret_scan?.exclusions),
    REGISTER_PATH,
    'secret_scan.exclusions must be a list'
  )
  need(
    register?.secret_scan?.full_history_local_run !== undefined,
    REGISTER_PATH,
    'secret_scan.full_history_local_run must exist'
  )
  need(
    Array.isArray(register?.approved_inherited_edits),
    REGISTER_PATH,
    'approved_inherited_edits must be a list'
  )
  for (const edit of listOf(register?.approved_inherited_edits)) {
    const where = filled(edit?.path) ? edit.path : REGISTER_PATH
    need(
      filled(edit?.path) && SHA.test(edit?.base_blob_id ?? ''),
      where,
      'an approved edit needs a path and a 40-hex base_blob_id'
    )
    need(
      Array.isArray(edit?.approved_blob_ids) && edit.approved_blob_ids.every((id) => SHA.test(id)),
      where,
      'approved_blob_ids must be a list of 40-hex ids'
    )
    need(
      typeof edit?.owner_record === 'string',
      where,
      'owner_record must be text (empty until the owner answers)'
    )
  }
  need(
    typeof register?.required_checks?.required === 'boolean' &&
      validDate(register?.required_checks?.recorded),
    REGISTER_PATH,
    'required_checks needs a boolean and a date'
  )
  need(
    ['unknown', 'admitted', 'verified'].includes(register?.exposure?.state) &&
      validDate(register?.exposure?.recorded),
    REGISTER_PATH,
    'exposure needs a state (unknown, admitted or verified) and a date'
  )
  need(
    Array.isArray(register?.coverage?.provided) &&
      listOf(register?.coverage?.not_provided).length > 0,
    REGISTER_PATH,
    'coverage needs provided and not_provided lists'
  )
  return out
}

// Parsed facts of every ironorca-*.yml in the view; a file that does not parse carries its error.
function readForkWorkflows(view, parseYaml) {
  return [...view.paths.keys()].filter(isForkWorkflow).map((path) => {
    try {
      return { path, facts: readWorkflowFacts(view.read(path), parseYaml) }
    } catch (error) {
      return { path, error }
    }
  })
}

export function checkBranchPlacement(register, workflows) {
  const out = []
  const record = register?.branches
  if (!validDate(record?.recorded) || !filled(record?.main) || !filled(record?.[FORK_BRANCH])) {
    out.push(
      finding(
        'branch-placement',
        REGISTER_PATH,
        'the dated branch record (main and aidev02) is missing'
      )
    )
  }
  for (const { path, facts } of workflows) {
    const branches = facts?.pushBranches
    if (
      facts &&
      !(Array.isArray(branches) && branches.length === 1 && branches[0] === FORK_BRANCH)
    ) {
      out.push(finding('branch-placement', path, `push.branches must be exactly [${FORK_BRANCH}]`))
    }
  }
  return out
}

export function checkForkFileSurvival(register, view, baseView) {
  const out = []
  const manifest = new Set(listOf(register?.fork_files))
  for (const path of manifest) {
    if (!view.paths.has(path)) {
      out.push(finding('fork-file-survival', path, `manifest path is missing from ${view.label}`))
    }
  }
  for (const path of view.paths.keys()) {
    if (isForkFilePath(path) && !manifest.has(path)) {
      out.push(finding('fork-file-survival', path, 'fork file is not in the register manifest'))
    }
  }
  for (const path of baseView?.paths.keys() ?? []) {
    if (isForkFilePath(path) && !view.paths.has(path)) {
      out.push(
        finding(
          'fork-file-survival',
          path,
          `fork file present in ${baseView.label} is missing from ${view.label}`
        )
      )
    }
  }
  return out
}

export function checkInventory(register, view) {
  const out = []
  const rows = new Map()
  for (const row of listOf(register?.rows)) {
    rows.set(row?.path, (rows.get(row?.path) ?? 0) + 1)
  }
  for (const path of view.paths.keys()) {
    const count = rows.get(path) ?? 0
    if (isInherited(path) && count !== 1) {
      out.push(
        finding(
          'inventory',
          path,
          count === 0
            ? 'inherited file has no register row'
            : `inherited file has ${count} register rows, expected exactly one`
        )
      )
    }
  }
  for (const path of rows.keys()) {
    if (!view.paths.has(path)) {
      out.push(finding('inventory', String(path), 'register row names a path that does not exist'))
    }
  }
  return out
}

export function checkInheritedUnchanged(register, baseline, view) {
  const out = []
  const edits = new Map(listOf(register?.approved_inherited_edits).map((edit) => [edit.path, edit]))
  const expected = new Map(baseline.entries.map((entry) => [entry.path, entry.blob]))
  for (const [path, blob] of expected) {
    const now = view.paths.get(path)
    if (now === undefined) {
      out.push(finding('inherited-unchanged', path, 'inherited file is deleted or renamed'))
    } else if (now !== blob) {
      const edit = edits.get(path)
      const approved =
        edit && filled(edit.owner_record) && listOf(edit.approved_blob_ids).includes(now)
      if (!approved) {
        out.push(
          finding(
            'inherited-unchanged',
            path,
            edit
              ? 'inherited file changed to a blob that is not an approved one (needs a recorded blob id and a non-empty owner_record)'
              : 'inherited file changed'
          )
        )
      }
    }
  }
  for (const path of view.paths.keys()) {
    if (isInherited(path) && !expected.has(path)) {
      out.push(
        finding(
          'inherited-unchanged',
          path,
          'inherited file is added or renamed (not in the baseline)'
        )
      )
    }
  }
  for (const edit of edits.values()) {
    const ids = listOf(edit.approved_blob_ids)
    if (expected.get(edit.path) !== edit.base_blob_id) {
      out.push(
        finding(
          'inherited-unchanged',
          edit.path,
          'approved edit base_blob_id does not equal the baseline blob id'
        )
      )
    }
    if (ids.length > 1) {
      out.push(finding('inherited-unchanged', edit.path, 'at most one approved blob id is allowed'))
    }
    if (ids.length > 0 && !filled(edit.owner_record)) {
      out.push(
        finding(
          'inherited-unchanged',
          edit.path,
          'an approved blob id needs a non-empty owner_record'
        )
      )
    }
  }
  return out
}

export function checkBaselineUnchanged(view, baseView) {
  if (!baseView?.paths.has(BASELINE_PATH)) {
    return []
  }
  return baseView.paths.get(BASELINE_PATH) === view.paths.get(BASELINE_PATH)
    ? []
    : [
        finding(
          'baseline-unchanged',
          BASELINE_PATH,
          `baseline file differs from ${baseView.label}; regenerate it only for a deliberate upstream catch-up`
        )
      ]
}

export function checkForkWorkflowRules(workflows) {
  const out = []
  for (const { path, facts, error } of workflows) {
    const bad = (message) => out.push(finding('fork-workflow-rules', path, message))
    if (error) {
      bad(`workflow does not parse: ${error.message}`)
      continue
    }
    if (facts.hasPathsKey) {
      bad('a trigger has a paths: filter')
    }
    for (const trigger of ['pull_request_target', 'schedule', 'workflow_dispatch']) {
      if (facts.triggers.includes(trigger)) {
        bad(`trigger ${trigger} is not allowed`)
      }
    }
    const name = path
      .split('/')
      .pop()
      .replace(/\.yml$/, '')
    const group = `${name}-\${{ github.event.pull_request.number || github.sha }}`
    if (facts.concurrency?.group !== group || facts.concurrency?.cancelInProgress !== true) {
      bad(`concurrency must be group "${group}" with cancel-in-progress: true`)
    }
    if (facts.usesSecrets && !facts.jobs.some((job) => job.usesSecrets)) {
      bad('workflow level uses secrets')
    }
    for (const job of facts.jobs) {
      const at = `job ${job.id}`
      if (!(typeof job.timeoutMinutes === 'number' && job.timeoutMinutes < 360)) {
        bad(`${at}: timeout-minutes must be a number below 360`)
      }
      if (job.name === 'PR checks passed') {
        bad(`${at}: a job must not be named "PR checks passed"`)
      }
      if (job.usesSecrets) {
        bad(`${at}: uses secrets`)
      }
      const label = job.runsOn
      if (
        typeof label !== 'string' ||
        label.includes('${{') ||
        label.includes('vars.') ||
        /self-hosted/i.test(label)
      ) {
        bad(`${at}: runs-on must be one literal hosted label`)
      }
      if (![null, false, 'false'].includes(job.continueOnError)) {
        bad(`${at}: continue-on-error is not allowed`)
      }
    }
  }
  return out
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// Runs every check, collects every finding, then returns 0 (pass), 1 (problems) or 2 (usage or configuration error).
export function runGuard({ cwd = process.cwd(), head = 'HEAD', base = null, parseYaml }) {
  try {
    if (!parseYaml) {
      throw new ConfigError('Run the guard with the pinned Bun runtime (Bun.YAML is missing).')
    }
    const context = { cwd }
    if (git(context, ['rev-parse', '--is-inside-work-tree']).trim() !== 'true') {
      throw new ConfigError('Not inside a git work tree.')
    }
    context.cwd = git(context, ['rev-parse', '--show-toplevel']).trim()
    const view = head === 'worktree' ? readWorkTreeView(context) : readGitRefView(context, head)
    const baseView = base && !/^0+$/.test(base) ? readGitRefView(context, base) : null
    if (![...view.paths.keys()].some(isForkFilePath)) {
      throw new ConfigError(`No file in ${view.label} matches the fork-file globs; wrong head?`)
    }
    const registerText = view.read(REGISTER_PATH)
    if (registerText === null) {
      throw new ConfigError(`${REGISTER_PATH} is missing from ${view.label}.`)
    }
    const baselineText = view.read(BASELINE_PATH)
    if (baselineText === null) {
      throw new ConfigError(`${BASELINE_PATH} is missing from ${view.label}.`)
    }
    const results = new Map(CHECK_NAMES.map((name) => [name, []]))
    const add = (name, list) => results.get(name).push(...list)
    let register = null
    try {
      register = parseYaml(registerText.replace(/^﻿/, ''))
    } catch (error) {
      add('register-shape', [
        finding('register-shape', REGISTER_PATH, `register does not parse: ${error.message}`)
      ])
    }
    if (register && listOf(register.fork_files).length === 0) {
      throw new ConfigError('The fork-file manifest (fork_files) is empty.')
    }
    const baseline = parseJson(baselineText)
    const workflows = readForkWorkflows(view, parseYaml)
    if (register) {
      add('register-shape', checkRegisterShape(register))
      add('fork-file-survival', checkForkFileSurvival(register, view, baseView))
      add('inventory', checkInventory(register, view))
    }
    add('branch-placement', checkBranchPlacement(register, workflows))
    add(
      'inherited-unchanged',
      Array.isArray(baseline?.entries)
        ? checkInheritedUnchanged(register, baseline, view)
        : [
            finding(
              'inherited-unchanged',
              BASELINE_PATH,
              'baseline file does not parse or has no entries'
            )
          ]
    )
    add('baseline-unchanged', checkBaselineUnchanged(view, baseView))
    add('fork-workflow-rules', checkForkWorkflowRules(workflows))
    const lines = [
      `Fork boundary check of ${view.label}${baseView ? ` against ${baseView.label}` : ' (no base commit given)'}`
    ]
    let total = 0
    for (const [name, list] of results) {
      lines.push(`${list.length === 0 ? 'PASS' : 'FAIL'} ${name}`)
      for (const item of list) {
        lines.push(`  ${printable(item.path)}: ${printable(item.message)}`)
      }
      total += list.length
    }
    lines.push(
      total === 0 ? 'Fork boundary check passed.' : `Fork boundary check found ${total} problem(s).`
    )
    return { exitCode: total === 0 ? 0 : 1, lines }
  } catch (error) {
    if (!(error instanceof ConfigError)) {
      throw error
    }
    return { exitCode: 2, lines: [printable(error.message)] }
  }
}

export function describeGuard() {
  return [
    'Fork boundary guard: reads git objects or the work tree only; makes no GitHub request; writes nothing.',
    `Register (${REGISTER_PATH}): schema ${SCHEMA}; keys basis, branches, rows (path, decision KEEP|DROP|ADAPT|OPEN, qualifier, reason, state proposed for DROP and ADAPT), fork_files, secret_scan, approved_inherited_edits, required_checks, exposure, coverage, notes.`,
    `Checks: ${CHECK_NAMES.join(', ')}`,
    '  register-shape: the register parses and has its required keys, enums and dates',
    '  branch-placement: the dated branch record exists; every ironorca-*.yml pushes only on aidev02',
    '  fork-file-survival: manifest paths exist; fork-glob files are in the manifest; none present at the base is missing',
    '  inventory: each inherited .github file has exactly one register row; each row names an existing path',
    '  inherited-unchanged: each inherited file keeps its baseline blob id, except one approved edit with an owner record',
    '  baseline-unchanged: the baseline file equals its version at the base commit',
    '  fork-workflow-rules: no paths filter, schedule, dispatch or pull_request_target; timeouts below 360; no secrets; literal hosted runner; fixed concurrency group',
    'Exit codes: 0 pass, 1 problems found, 2 usage or configuration error.',
    'NOT PROVIDED:',
    ...NOT_PROVIDED.map((item) => `  - ${item}`)
  ]
}

function parseArguments(argv) {
  const [command, ...rest] = argv
  if (command === 'describe' && rest.length === 0) {
    return { command }
  }
  if (command !== 'check') {
    throw new ConfigError(USAGE)
  }
  const options = { command, head: 'HEAD', base: null }
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index]
    const value = rest[index + 1]
    if ((flag !== '--base' && flag !== '--head') || value === undefined || value.startsWith('-')) {
      throw new ConfigError(`Unknown or incomplete option "${flag}". ${USAGE}`)
    }
    options[flag.slice(2)] = value
  }
  return options
}

function main(argv) {
  let result
  try {
    const options = parseArguments(argv)
    result =
      options.command === 'describe'
        ? { exitCode: 0, lines: describeGuard() }
        : runGuard({
            head: options.head,
            base: options.base,
            parseYaml: globalThis.Bun?.YAML?.parse
          })
  } catch (error) {
    if (!(error instanceof ConfigError)) {
      throw error
    }
    result = { exitCode: 2, lines: [error.message] }
  }
  for (const line of result.lines) {
    console.log(line)
  }
  return result.exitCode
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2))
}
