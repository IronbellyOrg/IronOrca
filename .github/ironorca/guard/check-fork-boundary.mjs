import { pathToFileURL } from 'node:url'
import { approvalEntries, checkApprovalFreezeFromViews } from './approval-freeze.mjs'
import { checkBaselineSource, runUpstreamTag, STABLE_TAG } from './baseline-source.mjs'
import { isForkFilePath, PROOF_WORKFLOW_PATH } from './fork-file-paths.mjs'
import { UPSTREAM_PROOF_NOTES } from './guard-description.mjs'
import { ConfigError, git, readGitRefView, readWorkTreeView } from './git-views.mjs'
import { proofBranchMessages, proofTriggerMessages } from './proof-workflow-rules.mjs'
import { readTriggers, readWorkflowFacts } from './workflow-reader.mjs'

export { ConfigError, readGitRefView, readWorkTreeView } from './git-views.mjs'

export const REGISTER_PATH = '.github/ironorca/register.yml'
export const BASELINE_PATH = '.github/ironorca/guard/inherited-file-baseline.json'
const SCHEMA = 'ironorca-register/1'
const DECISIONS = ['KEEP', 'DROP', 'ADAPT', 'OPEN']
const FORK_BRANCH = 'aidev02'
const SHA = /^[0-9a-f]{40}$/
const USAGE =
  'Usage: check-fork-boundary.mjs check [--base <sha>] [--head <ref|worktree>] | upstream-tag [--head <ref|worktree>] | describe'

export const CHECK_NAMES = [
  'register-shape',
  'branch-placement',
  'fork-file-survival',
  'inventory',
  'inherited-unchanged',
  'baseline-source',
  'fork-workflow-rules'
]

export const NOT_PROVIDED = [
  'daily or manual runs (scheduled and manual workflows run only from the default branch)',
  'merge blocking (a red check is not merge protection until the owner requires it)',
  'tracking issues',
  'runner edit-point checks',
  'runner-gate checks',
  'exposure checks',
  'GitHub-reading checks (disabled-workflow state, schedule health); the upstream tag proof is offline in the guard and the tag is network-supplied by the workflow',
  '.aidev02/ contents (the guard does not scan it or read what the proof scripts do)',
  'permissions and step-level continue-on-error of the proof workflow',
  "the fork workflows' dependence on upstream's config/.bun-version and @orca/process-host",
  'the two-branch identity check',
  'full-history secret scanning in CI',
  "detection of this guard workflow's own deletion (a check cannot detect its own removal)"
]

const finding = (check, path, message) => ({ check, path, message })
const isInherited = (path) => path.startsWith('.github/') && !isForkFilePath(path)
const isForkWorkflow = (path) => /^\.github\/workflows\/ironorca-[^/]*\.yml$/.test(path)
const filled = (value) => typeof value === 'string' && value.trim() !== ''
const listOf = (value) => (Array.isArray(value) ? value : [])
// Untrusted file names can forge runner log commands, so control characters print as ?.
const printable = (text) => String(text).replaceAll(/\p{Cc}/gu, '?')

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
  need(
    STABLE_TAG.test(register?.basis?.upstream_tag ?? ''),
    REGISTER_PATH,
    'basis.upstream_tag must be a stable upstream tag such as v1.4.295'
  )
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

// Parsed facts of every ironorca-*.yml and the proof workflow in the view; a file that does not parse carries its error.
function readForkWorkflows(view, parseYaml) {
  const wanted = (path) => isForkWorkflow(path) || path === PROOF_WORKFLOW_PATH
  return [...view.paths.keys()].filter(wanted).map((path) => {
    const proof = path === PROOF_WORKFLOW_PATH
    try {
      const text = view.read(path)
      const facts = readWorkflowFacts(text, parseYaml)
      if (!proof) {
        return { path, facts }
      }
      const parsed = parseYaml(text.replace(/^﻿/, ''))
      const push = readTriggers(parsed && typeof parsed === 'object' ? parsed : {}).map.push
      return { path, facts, proof, push }
    } catch (error) {
      return { path, error, proof }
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
  for (const { path, facts, proof } of workflows) {
    const branches = facts?.pushBranches
    if (facts && proof) {
      out.push(...proofBranchMessages(branches).map((m) => finding('branch-placement', path, m)))
    } else if (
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
  const edits = new Map(approvalEntries(register).map((edit) => [edit.path, edit]))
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
          'approved edit base_blob_id does not equal the baseline blob id; drop the entry in the update PR; re-approve in a later PR'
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

export function checkForkWorkflowRules(workflows) {
  const out = []
  for (const { path, facts, error, proof, push } of workflows) {
    const bad = (message) => out.push(finding('fork-workflow-rules', path, message))
    if (error) {
      bad(`workflow does not parse: ${error.message}`)
      continue
    }
    if (facts.hasPathsKey) {
      bad('a trigger has a paths: filter')
    }
    // The proof workflow's trigger subset rule already refuses these, and workflow_dispatch is allowed there.
    for (const trigger of proof ? [] : ['pull_request_target', 'schedule', 'workflow_dispatch']) {
      if (facts.triggers.includes(trigger)) {
        bad(`trigger ${trigger} is not allowed`)
      }
    }
    if (proof) {
      proofTriggerMessages(facts, push).forEach(bad)
    }
    const name = path
      .split('/')
      .pop()
      .replace(/\.yml$/, '')
    const group = `${name}-\${{ github.event.pull_request.number || github.sha }}`
    if (
      !proof &&
      (facts.concurrency?.group !== group || facts.concurrency?.cancelInProgress !== true)
    ) {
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
    const baseGiven = base !== null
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
    add(
      'inherited-unchanged',
      checkApprovalFreezeFromViews({ register, baseView, registerPath: REGISTER_PATH, parseYaml })
    )
    const source = checkBaselineSource({
      register,
      view,
      context,
      parseYaml,
      baseGiven,
      registerPath: REGISTER_PATH,
      baselinePath: BASELINE_PATH
    })
    add('baseline-source', source.findings)
    add('fork-workflow-rules', checkForkWorkflowRules(workflows))
    const against = baseView
      ? ` against ${baseView.label}`
      : baseGiven
        ? ' (base is all zeros; proof still checked)'
        : ' (no base commit given)'
    const lines = [`Fork boundary check of ${view.label}${against}`]
    let total = 0
    for (const [name, list] of results) {
      const skipped = name === 'baseline-source' && source.skip
      lines.push(
        list.length > 0 ? `FAIL ${name}` : skipped ? `SKIP ${name}: ${source.skip}` : `PASS ${name}`
      )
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
    "  baseline-source: the baseline file equals the named upstream tag's files, regenerated from the tag (needs the tag fetched by CI)",
    '  fork-workflow-rules: no paths filter, schedule, dispatch or pull_request_target; timeouts below 360; no secrets; literal hosted runner; fixed concurrency group',
    ...UPSTREAM_PROOF_NOTES,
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
  if (command !== 'check' && command !== 'upstream-tag') {
    throw new ConfigError(USAGE)
  }
  const flags = command === 'check' ? ['--base', '--head'] : ['--head']
  const options = { command, head: 'HEAD', base: null }
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index]
    const value = rest[index + 1]
    if (!flags.includes(flag) || value === undefined || value.startsWith('-')) {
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
    const parseYaml = globalThis.Bun?.YAML?.parse
    if (options.command === 'describe') {
      result = { exitCode: 0, lines: describeGuard() }
    } else if (options.command === 'upstream-tag') {
      result = runUpstreamTag({ head: options.head, parseYaml, registerPath: REGISTER_PATH })
    } else {
      result = runGuard({ head: options.head, base: options.base, parseYaml })
    }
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
