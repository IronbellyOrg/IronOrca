# Reflect report (pre-execution): TASK-WF-designSpec-20261230-175646

status: partial | tier 2 | verdict: FAIL (1 blocking) | coverage degraded: parsed-sparse | citations 17 checked, 4 dropped

## In plain words

Background: A review of the one-task plan for the ownership check on pull requests, before anyone builds it.
What each answer does: No answer needed.
Risks: As written, the plan can be finished without ever showing a pull request that the new check turns red.

## Findings

| ID  | Grade               | Finding                                                                                                                                                                         | Evidence                                                                   | Fix                                                                                                                                                                               |
| --- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Blocking (Missing): | The red pull request the criterion requires as proof is not owed anywhere in the plan; Task 1 claims the requirement but its checks stop at a local clone.                      | source.md:30, source.md:40, TASK-WF-designSpec-20261230-175646.md:22,32,36 | State that the requirement stays open, as an explicit delivery gate, until the pull request's first head fails naming the workflow commit and the manifest commit turns it green. |
| M2  | Medium:             | A plain clone does not test the job's partial, sparse checkout (a difference, not a shown failure; the blob filtering is GitHub checkout behaviour, not shown by a cited line). | TASK-WF-designSpec-20261230-175646.md:28,36                                | Make the test clone with `--filter=blob:none --sparse` and sparse-checkout `.aidev02`.                                                                                            |
| M3  | Medium:             | The evidence file `t1-ownership-check.log` is git-ignored, so staging `.dev/tasks` leaves it out.                                                                               | .gitignore:72                                                              | Name it `.txt`.                                                                                                                                                                   |
| M4  | Medium:             | Commits touching `.dev/tasks/` also need assigning; a record commit or package move after the manifest commit turns the check red.                                              | .aidev02/proof/manifest-check.sh:120-125, source.md:26                     | Manifest commit assigns every non-exempt commit and no non-exempt commit follows it, the package move to `done/` included.                                                        |

Dropped by the evidence validator: M5 (no pull request run on conflict), M6 (header comment), M7 (review table rows). All three were notes.

## Coverage

Parsed requirements 2 of 2 mapped to Task 1. Union (with 10 inferred rows) 7 of 12 by the text rule; see `t1-card.md`.

## Inferred requirements (Pass 2)

See the INF rows in `t1-card.md` (source lines and match results).

## Run notes

- Reviewers: analyzer (opus class), qa (haiku class). The shared review panel fell back to the legacy rotation (no anchor model after excluding the executor class).
- Calibrator scores: tier 1 card 0.62, reviewer cards 0.68 and 0.54. The calibrator is the same model class as the plan's author, so that separation is degraded.
- Merge: `sc-adversarial-protocol`, one debate round (`--depth quick`; the reflect protocol names `standard`, so round 2 and the invariant probe were not run). Convergence 0.80.
- Deviation-pattern memory was not written to the tracked `docs/memory/` file: the worker contract limits repository changes to this issue.

## Recommendations

Repair M1 before implementing; M2 to M4 in the one medium pass.
