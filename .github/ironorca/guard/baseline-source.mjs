import { isForkFilePath } from './fork-file-paths.mjs'
import { generateBaseline, printJson } from './generate-inherited-file-baseline.mjs'
import { ConfigError, git, readGitRefView, readWorkTreeView } from './git-views.mjs'

export const STABLE_TAG = /^v[0-9]+\.[0-9]+\.[0-9]+$/
export const PRIVATE_REF_PREFIX = 'refs/ironorca/upstream/'
const UPSTREAM_URL = 'https://github.com/stablyai/orca.git'
const SKIP_NO_BASE = 'no --base supplied; upstream source not checked'

const finding = (path, message) => ({ check: 'baseline-source', path, message })
const fetchCommand = (tag) =>
  `git fetch --no-tags --depth=1 ${UPSTREAM_URL} refs/tags/${tag}:${PRIVATE_REF_PREFIX}${tag}`
const regenerateCommand = (tag) =>
  `bun .github/ironorca/guard/generate-inherited-file-baseline.mjs --basis ${PRIVATE_REF_PREFIX}${tag} --out .github/ironorca/guard/inherited-file-baseline.json`

function peelRef(context, ref) {
  try {
    return git(context, ['rev-parse', '--verify', `${ref}^{commit}`]).trim()
  } catch (error) {
    if (error instanceof ConfigError) {
      return null
    }
    throw error
  }
}

// Proves that the committed baseline is what the named upstream tag holds; reads git objects only.
export function checkBaselineSource({
  register,
  view,
  context,
  parseYaml,
  baseGiven,
  registerPath,
  baselinePath
}) {
  if (!baseGiven) {
    return { findings: [], skip: SKIP_NO_BASE }
  }
  const tag = register?.basis?.upstream_tag
  if (typeof tag !== 'string' || !STABLE_TAG.test(tag)) {
    return {
      findings: [
        finding(
          registerPath,
          'basis.upstream_tag must name a stable upstream tag such as v1.4.295; the baseline cannot be proved without it'
        )
      ],
      skip: null
    }
  }
  const ref = `${PRIVATE_REF_PREFIX}${tag}`
  const commit = peelRef(context, ref)
  if (commit === null) {
    throw new ConfigError(
      `upstream tag ${tag} was not fetched into ${ref}; fetch it with: ${fetchCommand(tag)}`
    )
  }
  const findings = []
  if (register.basis.commit !== commit) {
    findings.push(
      finding(
        registerPath,
        `basis.commit ${register.basis.commit} is not the commit of upstream ${tag} (${commit})`
      )
    )
  }
  let regenerated
  let tagTree
  try {
    regenerated = generateBaseline(ref, parseYaml, context.cwd)
  } catch (error) {
    throw new ConfigError(`could not read upstream ${tag}: ${error.message}`)
  }
  const blob = git(context, ['hash-object', '--stdin'], {
    input: `${printJson(regenerated)}\n`
  }).trim()
  if (blob !== view.paths.get(baselinePath)) {
    findings.push(
      finding(
        baselinePath,
        `baseline file is not what upstream ${tag} (${commit}) holds; regenerate it with: ${fetchCommand(tag)} then ${regenerateCommand(tag)}`
      )
    )
  }
  const counts = {
    file_count: regenerated.basis.fileCount,
    workflow_count: regenerated.basis.workflowCount
  }
  for (const [key, expected] of Object.entries(counts)) {
    if (register.basis[key] !== expected) {
      findings.push(
        finding(registerPath, `basis.${key} ${register.basis[key]} must equal ${expected}`)
      )
    }
  }
  try {
    tagTree = readGitRefView(context, ref)
  } catch (error) {
    throw new ConfigError(`could not read upstream ${tag}: ${error.message}`)
  }
  for (const path of tagTree.paths.keys()) {
    if (isForkFilePath(path)) {
      findings.push(finding(path, `path the fork owns is present in upstream ${tag}`))
    }
  }
  return { findings, skip: null }
}

// Prints the declared upstream tag so a workflow can fetch it; any register content gives exit 0, only usage or git errors give 2.
export function runUpstreamTag({ cwd = process.cwd(), head = 'HEAD', parseYaml, registerPath }) {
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
    let register = null
    try {
      const text = view.read(registerPath)
      register = text === null ? null : parseYaml(text)
    } catch (error) {
      if (error instanceof ConfigError) {
        throw error
      }
    }
    const tag = register?.basis?.upstream_tag
    return { exitCode: 0, lines: typeof tag === 'string' && STABLE_TAG.test(tag) ? [tag] : [] }
  } catch (error) {
    if (!(error instanceof ConfigError)) {
      throw error
    }
    return { exitCode: 2, lines: [error.message] }
  }
}
