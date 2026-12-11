// Rules that apply only to .github/workflows/orca-port-proof.yml (the port's proof workflow).
export const PROOF_PUSH_BRANCHES = ['port/**', 'auto/orca-sync-**', 'auto/orca-trial-**']
const ALLOWED_TRIGGERS = ['push', 'workflow_dispatch']

export function proofBranchMessages(branches) {
  const ok =
    Array.isArray(branches) &&
    branches.length === PROOF_PUSH_BRANCHES.length &&
    PROOF_PUSH_BRANCHES.every((pattern) => branches.includes(pattern))
  return ok ? [] : [`push.branches must be exactly [${PROOF_PUSH_BRANCHES.join(', ')}]`]
}

// facts come from readWorkflowFacts; pushBlock is the raw on.push value from readTriggers.
export function proofTriggerMessages(facts, pushBlock) {
  const out = []
  if (facts.onForm !== 'map') {
    out.push('on: must be a mapping of triggers (a list or text form fires on every branch)')
  }
  for (const trigger of facts.triggers.filter((name) => !ALLOWED_TRIGGERS.includes(name))) {
    out.push(`trigger ${trigger} is not allowed (only push and workflow_dispatch)`)
  }
  if (!facts.triggers.includes('push')) {
    out.push('trigger push is required')
  }
  const plainMapping = pushBlock && typeof pushBlock === 'object' && !Array.isArray(pushBlock)
  if (!plainMapping || Object.keys(pushBlock).join() !== 'branches') {
    out.push('on.push must be a mapping whose only key is branches')
  }
  return out
}
