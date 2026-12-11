const WORKFLOW_PATH = /^\.github\/workflows\/[^/]+\.ya?ml$/

// Matches `secrets.X`, `secrets['X']` and a bare `secrets` context inside an expression.
const SECRETS_USE = /\bsecrets\s*[.[]|\$\{\{[^}]*\bsecrets\b/

export function isWorkflowPath(path) {
  return WORKFLOW_PATH.test(path)
}

function usesSecrets(value) {
  return SECRETS_USE.test(JSON.stringify(value) ?? '')
}

export function readTriggers(workflow) {
  // Why: YAML 1.1 parsers turn the bare key `on` into boolean true.
  const on = workflow.on ?? workflow.true
  if (typeof on === 'string') {
    return { form: 'string', names: [on], map: {} }
  }
  if (Array.isArray(on)) {
    return { form: 'list', names: [...on], map: {} }
  }
  if (on && typeof on === 'object') {
    return { form: 'map', names: Object.keys(on), map: on }
  }
  return { form: 'none', names: [], map: {} }
}

function readConcurrency(concurrency) {
  if (typeof concurrency === 'string') {
    return { group: concurrency, cancelInProgress: null }
  }
  if (concurrency && typeof concurrency === 'object') {
    return {
      group: concurrency.group ?? null,
      cancelInProgress: concurrency['cancel-in-progress'] ?? null
    }
  }
  return null
}

function readJob(id, job) {
  const body = job && typeof job === 'object' ? job : {}
  return {
    id,
    name: body.name ?? id,
    runsOn: body['runs-on'] ?? null,
    timeoutMinutes: body['timeout-minutes'] ?? null,
    permissions: body.permissions ?? null,
    if: body.if ?? null,
    continueOnError: body['continue-on-error'] ?? null,
    // Why: `secrets: inherit` on a reusable-workflow call hands over secrets with no `secrets.` text.
    usesSecrets: usesSecrets(body) || body.secrets !== undefined
  }
}

// parseYaml is injected, as in .github/scripts/check-required-pr-context.mjs, so Node and Bun both run this.
export function readWorkflowFacts(text, parseYaml) {
  // Why: one inherited workflow starts with a byte-order mark and the two parsers need not agree on it.
  const parsed = parseYaml(text.replace(/^﻿/, ''))
  const workflow = parsed && typeof parsed === 'object' ? parsed : {}
  const triggers = readTriggers(workflow)
  const pullRequest = triggers.map.pull_request
  const push = triggers.map.push
  const jobs = workflow.jobs && typeof workflow.jobs === 'object' ? workflow.jobs : {}
  return {
    onForm: triggers.form,
    triggers: triggers.names,
    hasPathsKey: Object.values(triggers.map).some(
      (trigger) => trigger && typeof trigger === 'object' && 'paths' in trigger
    ),
    pullRequestTypes: pullRequest?.types ?? null,
    pushBranches: push?.branches ?? null,
    concurrency: readConcurrency(workflow.concurrency),
    jobs: Object.entries(jobs).map(([id, job]) => readJob(id, job)),
    usesSecrets: usesSecrets(workflow)
  }
}
