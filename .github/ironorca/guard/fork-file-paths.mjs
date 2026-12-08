// The three fork-file globs: .github/ironorca/**, .github/workflows/ironorca-*.yml, config/scripts/ironorca-*.test.mjs.
const FORK_FILE_PATTERNS = [
  /^\.github\/ironorca\/.+/,
  /^\.github\/workflows\/ironorca-[^/]*\.yml$/,
  /^config\/scripts\/ironorca-[^/]*\.test\.mjs$/
]

export function isForkFilePath(path) {
  return FORK_FILE_PATTERNS.some((pattern) => pattern.test(path))
}
