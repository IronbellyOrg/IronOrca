// The three fork-file globs plus one exact path: .github/ironorca/**, .github/workflows/ironorca-*.yml, config/scripts/ironorca-*.test.mjs, and the port's proof workflow.
// Why an exact path: upstream owns .github/workflows/orca-server-artifact.yml, so an orca-* pattern would claim a file that is not ours.
export const PROOF_WORKFLOW_PATH = '.github/workflows/orca-port-proof.yml'

const FORK_FILE_PATTERNS = [
  /^\.github\/ironorca\/.+/,
  /^\.github\/workflows\/ironorca-[^/]*\.yml$/,
  /^config\/scripts\/ironorca-[^/]*\.test\.mjs$/,
  /^\.github\/workflows\/orca-port-proof\.yml$/
]

export function isForkFilePath(path) {
  return FORK_FILE_PATTERNS.some((pattern) => pattern.test(path))
}
