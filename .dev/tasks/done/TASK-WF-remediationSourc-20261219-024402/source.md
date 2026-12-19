# Remediation source: IronOrca issue 36, the ownership check counts commits of an older upstream release as fork commits

## Summary

`.aidev02/proof/manifest-check.sh` builds the range of fork commits as `HEAD` minus the single named upstream tag (`:109`, `git rev-list --no-merges "$tag..HEAD"`). Upstream release tags are not a chain: after a sync merges v1.4.296, the side commits of v1.4.295 (4eaacae04356849f4e104fa013bbd31551631ed6 and 953f15ea18f19b582d3cc10f40147a0583d51daf) stay in the 77-commit range and block at `:138` ("never assigned"). Fix: subtract every stable `vX.Y.Z` tag merged into HEAD (range 72), keep only upstream tags in the proof workflow's candidate checkout so a fork-only tag cannot shrink the range, remove the three manifest entries that become out-of-range, and add one history test.

Diagnosis report: `.dev/troubleshoot/build-ownership-manifest-check-counts-side-20261219005923/REPORT.md` (status success, tier 2, confidence 0.83; four cards converge on this one fix). Issue: https://github.com/IronbellyOrg/IronOrca/issues/36 (pull requests say "Refs #36", never a closing word).

## Files to change

1. `.aidev02/proof/manifest-check.sh`
   - At `:109` replace the range with: `mapfile -t merged < <(git -C "$candidate" tag --merged HEAD | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$')` then `mapfile -t range < <(git -C "$candidate" rev-list --no-merges HEAD "${merged[@]/#/^refs/tags/}" | LC_ALL=C sort)` (verified in a scratch copy: 72 commits, valid with the manifest trimmed). The `refs/tags/` prefix keeps a branch named like a tag from being picked.
   - Keep `--upstream-tag` required, printed as `upstream_tag`, and checked as merged into HEAD (`:57`, `:99-107` unchanged).
   - Reword the header comment at `:11-18` (the range is the non-merge commits of HEAD not reachable from any stable upstream tag merged into HEAD; `--upstream-tag` names the tag being ported and must be merged; the caller must keep fork-only tags out of the checkout, the proof workflow does) and the tail of the `:131` message so it no longer says `$tag..HEAD`. No new flag, no new output field.
2. `.github/workflows/orca-port-proof.yml`: in the step "Import the upstream tags into the candidate checkout" add `--prune` to the existing `git fetch --no-tags "$GITHUB_WORKSPACE/pristine" '+refs/tags/*:refs/tags/*'` (`:141`), so the candidate keeps exactly the pristine checkout's tags (verified in `artifacts/tag-sim.txt` arm C). If `--prune` fails the check on the pull request, use the alternative verified in arms A and B: one line `git tag -l | xargs -r git tag -d` before the fetch. Update the comment at `:138-139` to say fork-only tags are dropped. Check that `:142` (`rev-parse --verify`) and the baseline lookup at `:215` still work. Do not touch the `proof-guard` blocks.
3. `.aidev02/ownership.json`: remove `1c6ac8c3c4d2c3dec2cb5966d225ca2a0e0471d3`, `4d5547e23f5eccdeb9e88e1b96c90728d07285e2` and `9507207032ccbb62c1a1c56ce57eb51ed1b6bae2` from `supporting.commits` (lines 2967-2969) and cut their sentence ("upstream release-snapshot commits of v1.4.245 (1c6ac8c3, 4d5547e2 and 95072070): v1.4.245 is not an ancestor of v1.4.295, so these three upstream commits stay in the range of the manifest check although they are upstream code and no fork change") from the `supporting.reason` text (line 2986). Do not add 4eaacae0 or 953f15ea. This is a removal: it gets its own line in the pull request body (what and why). The manifest stays oxfmt-clean (`pnpm exec oxfmt` after `pnpm install` in this worktree if node tools are needed; the Setup tab shows a failed node-pty build, which is not part of this fix).
4. `.aidev02/proof/manifest-check.test.sh` (new): see Acceptance criteria; one tiny throwaway history, no network.

No other file, no new flag, no new manifest field, no other refactor.

## Acceptance criteria

- AC1 (REQ-36001, REQ-36004): with two diverging upstream release branches (release A with a side commit S, release B not containing S, tagged v1.0.0 and v1.1.0) merged into a fork with one real fork commit, `manifest-check.sh --upstream-tag v1.1.0` returns valid with S unassigned; the same test run against today's `manifest-check.sh` (from `origin/aidev02`) fails that case.
- AC2 (REQ-36005): the same test shows these still fail: an unassigned real fork commit ("never assigned"), a commit assigned twice ("assigned more than once"), an assigned commit outside the range ("not a non-merge commit of the range"), a shallow checkout, a missing upstream tag, and a fork-only tag that was not removed (the checker blocks), plus that with local tags removed as the workflow does the result is valid. Include a mixed infrastructure plus application commit that still needs an assignment.
- AC3 (REQ-36003): the checker passes on the new `aidev02` head (baseline, `--upstream-tag v1.4.295`) with the three entries removed: range 72, assigned 38, excluded 34.
- AC4 (REQ-36002, REQ-36006): the checker passes on a scratch merge of this branch with v1.4.296 (and with v1.4.297, v1.4.298 and v1.4.299 where they merge cleanly, in a clone under /tmp with the tags from `/tmp/porter-crash.w8Jsa9JO/ironorca`, read-only source: clone or copy its git data into your own `/tmp` folder, never write to it) with no manual manifest commit. Textual merge conflicts may be resolved to the fork side because the checker reads only history, `ownership.json` and `package.json` scripts. State the commands and results in the pull request.
- AC5: the workflow change keeps the `:142` verify and the `:215` baseline lookup working (simulate the step in a throwaway repo pair under `/tmp`, as in `artifacts/tag-sim.txt`); other proof gates stay enabled.
- AC6: `pnpm exec oxfmt --check` and `pnpm exec oxlint` pass for the touched files that those tools handle; the new test and the checker run with `bash` and `jq` only.

## References

- Diagnosis: `.dev/troubleshoot/build-ownership-manifest-check-counts-side-20261219005923/REPORT.md`, `tier1-observation.md` (control arm, experiments E1-E4), `artifacts/` (captured outputs), `candidate-fixes.md`, the four hypothesis cards.
- Issue files: `.dev/issues/36/issue-summary.md`, `criteria.md` (REQ-36001 to REQ-36006).
- Scratch work: `/tmp/io36/fix/manifest-check.sh` (the two-line range change), `/tmp/io36/full` (partial clone with the v1.4.296 merge, own scratch).
- Evidence and records under `.dev/tasks/` are committed; each commit that touches `.dev/` needs its own `supporting.commits` entry in `.aidev02/ownership.json`, added by a following manifest-only commit (the manifest stays oxfmt-clean). Never stage `.dev/issues/` or `.dev/troubleshoot/`. Never force-push; do not merge the pull request.
- Follow-up outside this repository: the Coder repository's `orca-sync/ironorca/README.md` lists the sha256 of the proof scripts (orca-port-proof.yml header `:4-6`); it needs the new `manifest-check.sh` hash. Out of scope here; mention it in the pull request.

## Pipeline Hardening

Pipeline hardening not applicable: the defect is a false block (an upstream commit counted as a fork commit); no unvalidated generated artifact, review selector or persisted state reaches a consumer, and the escape risk of the fix (a fork-only tag shrinking the range) is guarded in the same change by the workflow tag step and by the new test. HC0 boundary scan: CLI/subprocess no, file/stdin/prompt delivery no, generated-artifact parser no, gate/severity/status enum no change, duplicated evaluator no (`hunk_coverage` is out of scope), persisted/resume state no, review/audit selector no, sibling pipeline no, prior-escape unmask no.

## Revision 1

- Replaces package: TASK-WF-remediationSourc-20261219-012605 (archived under .dev/tasks/archive/TASK-WF-remediationSourc-20261219-012605/)
- Review report: .dev/reflect/pre-remediationsourc-20261219012822/REPORT.md
- Fix map: ./artifacts/revision-log.md (diff: ./artifacts/plan.diff)
