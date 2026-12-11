// Plain-word statements that `describe` prints about the upstream proof; the checks themselves live in the other guard files.
export const UPSTREAM_PROOF_NOTES = [
  'Upstream proof: with --base, baseline-source regenerates the baseline from the tag named by basis.upstream_tag and requires the committed baseline, basis.commit, basis.file_count and basis.workflow_count to match it; no tag file may hold a path the fork owns.',
  'Omitting --base skips that proof and prints a SKIP baseline-source line saying the upstream source was not checked. An all-zero base still runs the proof.',
  'The tag is fetched by the workflow, not by the guard: it must exist as refs/ironorca/upstream/<tag> before the guard runs; the upstream-tag command prints the declared tag.',
  'Regenerate the baseline with: git fetch --no-tags --depth=1 https://github.com/stablyai/orca.git refs/tags/<tag>:refs/ironorca/upstream/<tag>, then bun .github/ironorca/guard/generate-inherited-file-baseline.mjs --basis refs/ironorca/upstream/<tag> --out .github/ironorca/guard/inherited-file-baseline.json',
  '.aidev02/ is unscanned: the guard does not read what the proof scripts do.',
  "Fork workflows are only ironorca-*.yml and the one exact path .github/workflows/orca-port-proof.yml; any other .github workflow must equal the tag's blob or it fails as an inherited addition.",
  'The proof workflow skips only the workflow_dispatch ban and the concurrency pattern; it must push only on port/**, auto/orca-sync-** and auto/orca-trial-**. Its permissions and step-level continue-on-error are not checked.',
  'Approval freeze: while basis.commit changes, approved inherited edits may only be removed. Residual: a branch-creation push of aidev02 has an all-zero base, so a fresh approval there is not compared.',
  'Weekly syncs: most weekly syncs need row edits when inventory lists added or removed paths, and an approval must be dropped when upstream changes the approved file.',
  "The fork workflows depend on upstream's config/.bun-version and @orca/process-host; a later bump of config/.bun-version needs a regenerated baseline."
]
