```yaml
contract_version: 1.9.0
status: success
mode: pre
tier_reached: 2
confidence_calibrated: 0.85 # mean of the two Tier 2 reviewer calibrations (0.80 and 0.90); the Tier 1 card calibrated 0.64
citations_total: 35
citations_revalidated: 35
citations_dropped: 0
citations_inferred: 0
citation_budget_policy: sampled
coverage_degraded: parsed-sparse
review_verdict: FAIL
finding_counts: { blocking: 1, label_high: 0, medium: 2, note: 9 }
```

# Reflect report (UC-1, pre-execution): plan TASK-WF-remediationSourc-20261219-012605

## In plain words

Background: This reviews the written plan for fixing IronOrca issue 36 (the ownership check counts commits of an older upstream release as fork commits) before anyone builds it. Two independent read-only reviewers read the plan, then a structured debate merged their cards into one.
What each answer does: Repair the plan (the workflow's surgical route): one wording error in the test proof is fixed, then the plan is re-reviewed and built. Skip the repair: the plan's proof that the new test fails on today's checker could pass for the wrong reason, so a reviewer could not tell whether the test really catches the bug.
Risks: The repair changes only plan text, not code. The two Medium and nine Note findings do not block the build; the Medium ones are repaired in one separate pass.

## Verdict

FAIL: one Blocking finding. Review tier 2; merge method adversarial (convergence 1.0, base reviewer-1, 17 of 17 diff points agreed after round 2). Coverage: parsed requirements 6 of 6 (REQ-36001 to REQ-36006, exact via the plan's `Covers:` lines), union 12 of 14; `coverage_degraded: parsed-sparse` (8 inferred rows against 6 parsed) forced Tier 2. Artifacts: `.dev/reflect/pre-remediationsourc-20261219012822/adversarial/merged-output.md` (the merged card, with the exact corrected wording), `.../adversarial/adversarial/` (debate, scoring, merge log).

## Findings (merged, graded)

### F1 Blocking (Decision): the old-checker proof can pass for the wrong reason

- Evidence: `.aidev02/proof/manifest-check.sh:62` looks for `ownership.validate.jq` only in `$here/config/` or `$here/`; `:65` stops with `ownership.validate.jq is missing next to manifest-check.sh`. Plan Task 4 acceptance bullet 2 says only "a copy of manifest-check.sh from origin/aidev02, made with git show into a scratch file" and asks for a non-zero exit and the old-release case reported failed. A lone copy fails every case for the missing validator, so the bullet never shows that today's checker blocks on S (REQ-36004, spec AC1 at `source.md:23`).
- Required plan edits (full text in the merged card, `corrected_wording`): plan line 74, the test keeps running after a failed case, counts failures and prints the case name, expected and actual exit code, expected substring and the checker's full output for each failure; plan line 89, a scratch folder under /tmp holds both `manifest-check.sh` and `ownership.validate.jq` made with `git show` from `origin/aidev02`, the log is written with a redirect and ends with the exit code, shows the line `::error::commit <id of S> is never assigned ...` and `"range_commits":3`, contains no line `ownership.validate.jq is missing`, and the scratch folder is removed afterwards.
- Do not carry over: reviewer-2's remark that the other valid-expected cases "still behave normally". With the validator present, today's checker also fails the default-tag case, the out-of-range case and the second half of the fork-only case.

### Medium

- F2: Task 3 reads the `:215` baseline lookup (`orca-port-proof.yml:215`) instead of running it; spec AC5 (`source.md:27`) asks for a simulation. Fix: run the exact pipeline in the throwaway pair and save both outputs.
- F3: `orca-port-proof.yml:3` says the workflow is authored in Coder and installed here; no Coder follow-up for the workflow copy is named. Fix: add it to the pull request note.

### Note (never repaired)

F4 Task 4 dependency line is short (Tasks 1, 2, 3); F5 the `git status --short` clause cannot hold literally; F6 no format check on the workflow file in Task 3; F7 test fixture files and a fresh base per case are unspecified; F8 the minimal-manifest list is shorter than the validator requires; F9 the fork-only case names no substring or `--upstream-tag`; F10 pull request note items carried by no task; F11 old-checker run loose ends; F12 the `range_commits` substring and the pass-line count are not named.

## Inferred requirements (Pass 2)

Eight rows INF-001 to INF-008 (see `artifacts/coverage-matrix.yaml`): six match a task by containment, INF-007 and INF-008 are carried by the plan's Constraints section, not by a task.

## Grounding Gaps

None in the grounding-gaps.yaml sense (UC-1). Review limits: nothing was run on the Task 4 test history (per-case behavior derived by reading and hand tracing); the Coder repository was not readable; the partial clone may need the network for merges of v1.4.297 to v1.4.299; the runner's git version is not recorded.

## Recommendation

Repair F1 by the workflow's surgical route, then one Medium pass for F2 and F3, then build. Notes are not repaired.
