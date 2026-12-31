```yaml
contract_version: 1.9.0
status: success
mode: pre
tier_reached: 1
confidence_calibrated: 0.68
citations_total: 9
citations_revalidated: 9
citations_dropped: 0
citations_inferred: 0
citation_budget_policy: full_reread
coverage_degraded: parsed-sparse
```

## In plain words

Background: a review, before any code is written, of the plan for issue 65 (a quit conversation must stay ended after sleep and wake).
What each answer does: No answer needed.
Risks: the plan says a failed in-place restart needs no thought; on two narrow failure paths a pane could wake as a plain shell, and the pull request text would not name that case.

## Verdict

One blocking finding and two notes. The plan covers R1 to R5, the public-repository rule and the non-goals.

WARN: `--depth quick` held the review at one reviewer although the scorer's confidence (0.68) is below 0.85, the source's R1 to R5 labels are not in the accepted ID format (so 0 labelled IDs against 11 inferred rows), and the word matcher left 3 of 11 rows unmapped. The reviewer is also the plan's author.

## Findings

| ID  | Severity | Grade               | Finding                                                                    |
| --- | -------- | ------------------- | -------------------------------------------------------------------------- |
| F1  | HIGH     | Blocking (Decision) | Task 1's reason for leaving in-place restart alone is false on two paths.  |
| N1  | LOW      | Note:               | Task 2 relies on test names listed only in Task 1.                         |
| N2  | LOW      | Note:               | R1 is written with a local name; the line count behind it is a text count. |

### F1

- Claim: "a failed replacement has already had its stamp removed by `clearReplacedPaneBinding`".
- `src/main/ipc/pty/host-env/codex-restart-runtime.ts:259-262` returns `create_failed` with the terminal already stopped (Codex account preparation failing after the stop).
- `src/main/runtime/session-lifecycle/projection/restart-agent-pane-in-place.ts:186-189` sends that result to `failedStart` before the retire step at line 194.
- `src/main/runtime/session-lifecycle/projection/restart-agent-pane-in-place.ts:248-254` sends a throw to `failedStart`; when the retire step's own save fails, the save is rolled back and the stamp is still there.
- `src/main/runtime/session-lifecycle/projection/restart-agent-pane-in-place.ts:291-320` edits only the in-memory snapshot, so the saved stamp stays.
- Effect: only when that pane also has no resume record, it wakes as a plain shell. How often the record is missing on these paths was not shown.
- Fix: reword the Task 1 sentence to name the two paths, and add the case to the drawback in Task 3.

### N2

- `.oxlintrc.json:529` limits a `.ts` file to 300 counted lines; `.oxfmtrc.json` sets a 100-column width.

## Coverage

| Requirement                       | Task          |
| --------------------------------- | ------------- |
| R1                                | Task 1        |
| R2                                | Task 1        |
| R3                                | Task 2        |
| R4                                | Tasks 1 and 2 |
| R5                                | Task 3        |
| Public repository rule, non-goals | Constraints   |

## Inferred requirements (Pass 2)

| INF id  | Source line  | Match result                                |
| ------- | ------------ | ------------------------------------------- |
| INF-001 | source.md:5  | Task 3                                      |
| INF-002 | source.md:9  | Task 1                                      |
| INF-003 | source.md:10 | Task 1                                      |
| INF-004 | source.md:11 | Task 1                                      |
| INF-005 | source.md:12 | Task 1                                      |
| INF-006 | source.md:13 | Task 1                                      |
| INF-007 | source.md:14 | Task 1                                      |
| INF-008 | source.md:15 | unmapped by matcher; Task 2 on reading      |
| INF-009 | source.md:16 | unmapped by matcher; Task 1 on reading      |
| INF-010 | source.md:17 | Task 3                                      |
| INF-011 | source.md:21 | unmapped by matcher; Constraints on reading |

## Checked and found correct

- `src/shared/workspace-layout/commands/workspace-layout-process-commands.ts:76` drops `ptyId` and `incarnationId` on restart.
- `src/main/persistence/terminal-topology/command-application/layout-command-commit.ts:159` uses the same `applyCommandToSession` as the test fixture.
- `src/main/runtime/session-lifecycle/projection/restored-pane-materialize.ts:245` holds the guard.

## Inferred-claim audit

- `citations_inferred: 0`

## Recommendations

### R-001: Correct the restart sentence

- File: `.dev/tasks/to-do/TASK-WF-spec-20261230-170636/TASK-WF-spec-20261230-170636.md`
- Change: in Task 1 name the two failure paths; in Task 3 add the case to the drawback and acceptance criteria.
- Verifier: re-read `restart-agent-pane-in-place.ts:186-254` against the new sentence.
- Linked deviation(s): none
- Priority: P0
