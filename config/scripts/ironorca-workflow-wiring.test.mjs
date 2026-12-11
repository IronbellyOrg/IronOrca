import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { parse } from 'yaml'
import {
  commitAll,
  editRegister,
  freshRepo,
  git,
  privateRef,
  setupFixtures,
  teardownFixtures,
  write
} from '../../.github/ironorca/guard/tests/fork-boundary-fixtures.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const GUARDS = '.github/workflows/ironorca-guards.yml'
const SECRET_SCAN = '.github/workflows/ironorca-secret-scan.yml'
const BUN_CALL = 'bun .github/ironorca/guard/check-fork-boundary.mjs'

let fixtures

beforeAll(() => {
  fixtures = setupFixtures()
})

afterAll(teardownFixtures)

// The real run text of a step; the workflow file is parsed, never copied.
function stepBody(file, name) {
  const jobs = Object.values(parse(readFileSync(path.join(ROOT, file), 'utf8')).jobs)
  return jobs.flatMap((job) => job.steps).find((step) => step.name === name).run
}

// The guard through node and the yaml package, with the argument shape of the bun command line.
const wrapperSource = `import { createRequire } from 'node:module'
import { runGuard } from ${JSON.stringify(pathToFileURL(path.join(ROOT, '.github/ironorca/guard/check-fork-boundary.mjs')).href)}
import { runUpstreamTag } from ${JSON.stringify(pathToFileURL(path.join(ROOT, '.github/ironorca/guard/baseline-source.mjs')).href)}
const { parse } = createRequire(${JSON.stringify(path.join(ROOT, 'package.json'))})('yaml')
const [command, ...rest] = process.argv.slice(2)
const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : null)
const result =
  command === 'upstream-tag'
    ? runUpstreamTag({ head: option('--head'), parseYaml: parse, registerPath: '.github/ironorca/register.yml' })
    : runGuard({ head: option('--head'), base: option('--base'), parseYaml: parse })
for (const line of result.lines) console.log(line)
process.exitCode = result.exitCode
`

// Runs a real step body with bash -e in `directory`; git calls are logged, the bun calls go through the wrapper.
function runStep(script, directory, event, { upstream = null } = {}) {
  const work = mkdtempSync(path.join(fixtures.scratch, 'wiring-'))
  const shim = path.join(work, 'shim')
  mkdirSync(shim)
  const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim()
  const log = path.join(work, 'git.log')
  writeFileSync(
    path.join(shim, 'git'),
    '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$GIT_LOG"\nexec "$REAL_GIT" "$@"\n'
  )
  chmodSync(path.join(shim, 'git'), 0o755)
  writeFileSync(path.join(work, 'wrapper.mjs'), wrapperSource)
  const env = {
    ...process.env,
    ...event,
    GIT_LOG: log,
    REAL_GIT: realGit,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    PATH: `${shim}:${process.env.PATH}`,
    RUNNER_TEMP: work,
    GITHUB_ENV: path.join(work, 'github-env')
  }
  // A repository-local rewrite, because a `git -c` option cannot reach the git calls inside the step.
  const target = upstream ? pathToFileURL(upstream).href : 'file:///nonexistent-upstream'
  git(directory, 'config', `url.${target}.insteadOf`, 'https://github.com/stablyai/orca.git')
  const replaced = script.replaceAll(
    BUN_CALL,
    `${JSON.stringify(process.execPath)} ${path.join(work, 'wrapper.mjs')}`
  )
  writeFileSync(path.join(work, 'step.sh'), replaced)
  const result = spawnSync('bash', ['-e', path.join(work, 'step.sh')], {
    cwd: directory,
    env,
    encoding: 'utf8'
  })
  const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')
  return {
    status: result.status,
    out: `${result.stdout}${result.stderr}`,
    gitLog: read(log),
    scanBase: /SCAN_BASE=(.*)/.exec(read(path.join(work, 'github-env')))?.[1] ?? null,
    replacedCalls: script.split(BUN_CALL).length - 1
  }
}

const baseOf = (out) => /against ref ([0-9a-f]{40})/.exec(out)?.[1]
const pullRequest = (base) => ({
  EVENT_NAME: 'pull_request',
  PULL_REQUEST_BASE_SHA: base,
  PUSH_BEFORE_SHA: ''
})
const push = (before) => ({
  EVENT_NAME: 'push',
  PULL_REQUEST_BASE_SHA: '',
  PUSH_BEFORE_SHA: before
})

// c0 (the template), c1 and c2 on one line, and a merge of a side branch into a moved main.
function history(directory) {
  const c0 = git(directory, 'rev-parse', 'HEAD')
  const main = git(directory, 'rev-parse', '--abbrev-ref', 'HEAD')
  git(directory, 'checkout', '--quiet', '-b', 'side')
  write(directory, 'side.txt', 'side\n')
  const side = commitAll(directory)
  git(directory, 'checkout', '--quiet', main)
  write(directory, 'main.txt', 'main\n')
  const moved = commitAll(directory)
  git(directory, 'merge', '--quiet', '--no-ff', '-m', 'merge', 'side')
  return { c0, side, moved, merge: git(directory, 'rev-parse', 'HEAD') }
}

it.skipIf(process.platform === 'win32')('workflow_fetch_wiring', () => {
  const guardStep = stepBody(GUARDS, 'Check the fork boundary')
  const scanStep = stepBody(SECRET_SCAN, 'Export the tracked tree and find the base commit')
  expect(guardStep).not.toContain('git-pull-request-diff-base')
  expect(scanStep).not.toContain('git-pull-request-diff-base')

  // A merge HEAD on a pull_request event selects its first parent (both workflows).
  let directory = freshRepo()
  const merged = history(directory)
  let result = runStep(guardStep, directory, pullRequest(merged.c0), {
    upstream: fixtures.upstream
  })
  expect(result.replacedCalls).toBe(2)
  expect(baseOf(result.out), result.out).toBe(merged.moved)
  result = runStep(scanStep, directory, pullRequest(merged.c0))
  expect(result.scanBase).toBe(merged.moved)

  // A single-parent HEAD falls back to the payload base.
  directory = freshRepo()
  const c0 = git(directory, 'rev-parse', 'HEAD')
  write(directory, 'one.txt', '1\n')
  commitAll(directory)
  write(directory, 'two.txt', '2\n')
  commitAll(directory)
  result = runStep(guardStep, directory, pullRequest(c0), { upstream: fixtures.upstream })
  expect(baseOf(result.out), result.out).toBe(c0)
  expect(runStep(scanStep, directory, pullRequest(c0)).scanBase).toBe(c0)

  // A push selects the "before" sha, also when HEAD is a merge.
  result = runStep(guardStep, directory, push(c0), { upstream: fixtures.upstream })
  expect(baseOf(result.out), result.out).toBe(c0)
  directory = freshRepo()
  const again = history(directory)
  expect(
    baseOf(runStep(guardStep, directory, push(again.c0), { upstream: fixtures.upstream }).out)
  ).toBe(again.c0)
  expect(runStep(scanStep, directory, push(again.c0)).scanBase).toBe(again.c0)

  // A failing git rev-list stops the step before any guard call.
  const empty = path.join(fixtures.scratch, 'empty-repo')
  mkdirSync(empty)
  git(empty, 'init', '--quiet')
  write(empty, 'a.txt', 'a\n')
  git(empty, 'add', 'a.txt')
  result = runStep(guardStep, empty, pullRequest('0'.repeat(40)))
  expect(result.status).not.toBe(0)
  expect(result.out).not.toContain('Fork boundary check')
  result = runStep(scanStep, empty, pullRequest('0'.repeat(40)))
  expect(result.status).not.toBe(0)
  expect(result.scanBase).toBeNull()

  // A valid tag is fetched into its private ref and check passes.
  directory = freshRepo()
  const tip = git(directory, 'rev-parse', 'HEAD')
  git(directory, 'update-ref', '-d', privateRef('v9.9.0'))
  result = runStep(guardStep, directory, push(tip), { upstream: fixtures.upstream })
  expect(result.status, result.out).toBe(0)
  expect(result.out).toContain('PASS baseline-source')
  expect(git(directory, 'rev-parse', '--verify', `${privateRef('v9.9.0')}^{commit}`)).toMatch(
    /^[0-9a-f]{40}$/
  )

  // A malformed tag value never reaches git fetch, and check exits 1.
  for (const tag of ['main', 'v1$(touch marker)', '--upload-pack=x']) {
    directory = freshRepo()
    editRegister(directory, (register) => {
      register.basis.upstream_tag = tag
    })
    const before = git(directory, 'rev-parse', 'HEAD')
    commitAll(directory)
    result = runStep(guardStep, directory, push(before), { upstream: fixtures.upstream })
    expect(result.status, `${tag}: ${result.out}`).toBe(1)
    expect(result.gitLog, tag).not.toContain('refs/tags/')
    expect(existsSync(path.join(directory, 'marker')), tag).toBe(false)
  }

  // A cached private ref and an unreachable upstream leave no ref after the failed fetch, and check exits 2.
  directory = freshRepo()
  const cached = git(directory, 'rev-parse', '--verify', privateRef('v9.9.0'))
  expect(cached).toMatch(/^[0-9a-f]{40}$/)
  result = runStep(guardStep, directory, push(git(directory, 'rev-parse', 'HEAD')))
  expect(result.status, result.out).toBe(2)
  expect(result.out).toContain('::error::could not fetch the upstream tag')
  expect(
    spawnSync('git', ['rev-parse', '--verify', '-q', privateRef('v9.9.0')], { cwd: directory })
      .status
  ).not.toBe(0)
})
